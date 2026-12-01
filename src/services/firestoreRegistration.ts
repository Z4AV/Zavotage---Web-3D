import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { firebaseDb } from './firebase';

const usernamePattern = /^[a-z0-9_]{3,20}$/;

export class UsernameAlreadyTakenError extends Error {
  constructor() {
    super('Ese nombre ya está en uso');
    this.name = 'UsernameAlreadyTakenError';
  }
}

export async function createFirestoreUserProfile(
  user: User,
  email: string,
  requestedUsername: string,
): Promise<{ uid: string; username: string }> {
  if (!firebaseDb) throw new Error('Cloud Firestore no está configurado.');

  const username = requestedUsername.trim().toLowerCase();
  if (!usernamePattern.test(username)) {
    throw new Error('El nombre debe tener entre 3 y 20 letras, números o guiones bajos.');
  }

  const profileEmail = (user.email ?? email).trim();
  if (!profileEmail) throw new Error('Firebase no proporcionó un correo para el perfil privado.');

  const usernameRef = doc(firebaseDb, 'usernames', username);
  const publicProfileRef = doc(firebaseDb, 'publicProfiles', user.uid);
  const privateProfileRef = doc(firebaseDb, 'privateProfiles', user.uid);

  await runTransaction(firebaseDb, async (transaction) => {
    const [usernameSnapshot, publicProfileSnapshot, privateProfileSnapshot] = await Promise.all([
      transaction.get(usernameRef),
      transaction.get(publicProfileRef),
      transaction.get(privateProfileRef),
    ]);

    if (usernameSnapshot.exists()) {
      const reservedUsername = usernameSnapshot.data();
      if (reservedUsername.uid !== user.uid) throw new UsernameAlreadyTakenError();
      if (reservedUsername.username !== username) {
        throw new Error('La reserva de nombre de este perfil no coincide.');
      }
      if (publicProfileSnapshot.exists() && privateProfileSnapshot.exists()) {
        const publicProfile = publicProfileSnapshot.data();
        const privateProfile = privateProfileSnapshot.data();
        if (
          publicProfile.uid === user.uid
          && publicProfile.username === username
          && privateProfile.username === username
        ) return;
        throw new Error('Los datos de perfil no coinciden con la reserva de nombre.');
      }
      throw new Error('El perfil ya existe, pero está incompleto. Contacta al soporte para recuperarlo.');
    }

    if (publicProfileSnapshot.exists() || privateProfileSnapshot.exists()) {
      throw new Error('Ya existe un perfil sin una reserva de nombre.');
    }

    const createdAt = serverTimestamp();
    transaction.set(usernameRef, { uid: user.uid, username });
    transaction.set(publicProfileRef, { uid: user.uid, username, createdAt });
    transaction.set(privateProfileRef, { username, email: profileEmail, createdAt });
  });

  return { uid: user.uid, username };
}
