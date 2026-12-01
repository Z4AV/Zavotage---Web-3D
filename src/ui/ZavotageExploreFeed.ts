import { DEMO_WORLD } from '../data/demoWorld';
import { getPublicAssets, type AssetCategory, type StudioAsset } from '../services/assets';
import { getGLBUrl, isR2ThumbnailUrl } from '../services/r2Storage';
import type { PublicProfile, World, WorldCategory } from '../services/worlds';

type ExploreFilter = 'Para ti' | WorldCategory;

const filters: ExploreFilter[] = ['Para ti', 'Social', 'Música', 'Roleplay', 'Exploración'];

export class ZavotageExploreFeed {
  private root?: HTMLDivElement;
  private worlds: World[] = [];
  private people: PublicProfile[] = [];
  private filter: ExploreFilter = 'Para ti';
  private search = '';
  private loaded = false;
  private loading = false;
  private assets: StudioAsset[] = [];
  private assetsLoaded = false;
  private assetsLoading = false;
  private assetsError = '';
  private notice = '';
  private hero?: HTMLDivElement;
  private filterList?: HTMLDivElement;
  private worldGrid?: HTMLDivElement;
  private onlineList?: HTMLDivElement;
  private activityList?: HTMLDivElement;
  private status?: HTMLDivElement;
  private readonly onOpenWorld: (worldId: string) => void;

  constructor(onOpenWorld: (worldId: string) => void) {
    this.onOpenWorld = onOpenWorld;
    this.injectStyles();
  }

  public render(container: HTMLElement): void {
    if (!this.root) this.build();
    container.replaceChildren(this.root!);
    this.renderData();
    if (!this.loaded && !this.loading) void this.load();
    if (!this.assetsLoaded && !this.assetsLoading) void this.loadAssets();
  }

  public refreshAssets(): void {
    this.assetsLoaded = false;
    if (!this.assetsLoading) void this.loadAssets();
  }

  private injectStyles(): void {
    if (document.getElementById('zavotage-explore-styles')) return;
    const style = document.createElement('style');
    style.id = 'zavotage-explore-styles';
    style.textContent = `
      .zv-explore-root { min-height:100%; color:#F5F0E6; font-family:var(--zav-font,Inter,system-ui,sans-serif); }
      .zv-explore-search { display:flex; align-items:center; gap:10px; height:44px; margin-bottom:14px; padding:0 14px; border:1px solid rgba(212,175,55,.42); border-radius:10px; background:#080808; color:#D4AF37; }
      .zv-explore-search input { width:100%; border:0; outline:0; background:transparent; color:#F5F0E6; font-size:12px; }
      .zv-explore-search input::placeholder { color:#8e8879; }
      .zv-explore-columns { display:grid; grid-template-columns:minmax(0,1fr) 230px; gap:14px; align-items:start; }
      .zv-explore-main,.zv-explore-aside { min-width:0; display:grid; gap:14px; align-content:start; }
      .zv-explore-hero { position:relative; min-height:230px; overflow:hidden; display:flex; align-items:flex-end; padding:20px; border:1px solid rgba(212,175,55,.65); border-radius:14px; background:#111; }
      .zv-explore-hero-image { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; opacity:.42; }
      .zv-explore-hero::after { position:absolute; inset:0; content:""; background:linear-gradient(90deg,rgba(0,0,0,.92),rgba(0,0,0,.42) 75%),linear-gradient(0deg,rgba(0,0,0,.55),transparent 65%); }
      .zv-explore-hero-content { position:relative; z-index:1; max-width:620px; }
      .zv-explore-eyebrow { color:#F5D67A; font-size:9px; font-weight:800; letter-spacing:1.5px; }
      .zv-explore-hero h2 { margin:8px 0 5px; color:#F5F0E6; font-family:var(--zav-font-display,Georgia,serif); font-size:clamp(22px,3vw,34px); }
      .zv-explore-copy,.zv-explore-muted { color:#C9C2B4; font-size:11px; line-height:1.5; }
      .zv-explore-hero-meta { margin:7px 0 12px; color:#D4AF37; font-size:10px; }
      .zv-explore-primary { min-height:36px; padding:0 13px; border:1px solid #D4AF37; border-radius:7px; background:#D4AF37; color:#080808; font-size:10px; font-weight:900; cursor:pointer; }
      .zv-explore-primary:hover { background:#F5D67A; }
      .zv-explore-section-head { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; }
      .zv-explore-section-head h3,.zv-explore-panel h3 { color:#F5D67A; font-size:12px; font-weight:900; letter-spacing:.4px; }
      .zv-explore-filters { display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px; }
      .zv-explore-filter { padding:7px 10px; border:1px solid rgba(212,175,55,.32); border-radius:999px; background:#090909; color:#C9C2B4; font-size:9px; cursor:pointer; }
      .zv-explore-filter.active,.zv-explore-filter:hover { border-color:#D4AF37; background:#D4AF37; color:#080808; }
      .zv-explore-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; }
      .zv-world-card,.zv-explore-panel { min-width:0; overflow:hidden; border:1px solid rgba(212,175,55,.3); border-radius:11px; background:#0b0b0b; }
      .zv-world-image { display:block; width:100%; height:112px; object-fit:cover; background:#17120A; }
      .zv-world-card-body { padding:10px; }
      .zv-world-card h4 { overflow:hidden; color:#F5F0E6; font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
      .zv-world-owner { margin:4px 0 8px; color:#C9C2B4; font-size:9px; }
      .zv-world-card-meta { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; color:#D4AF37; font-size:9px; }
      .zv-world-card .zv-explore-primary { width:100%; min-height:31px; }
      .zv-explore-panel { padding:12px; }
      .zv-explore-panel h3 { margin-bottom:10px; }
      .zv-explore-person,.zv-explore-activity { display:grid; grid-template-columns:10px minmax(0,1fr); gap:8px; padding:8px 0; border-top:1px solid rgba(212,175,55,.12); }
      .zv-explore-online-dot { width:7px; height:7px; margin-top:3px; border-radius:50%; background:#D4AF37; box-shadow:0 0 8px rgba(212,175,55,.5); }
      .zv-explore-person strong,.zv-explore-activity strong { display:block; overflow:hidden; color:#F5F0E6; font-size:10px; text-overflow:ellipsis; white-space:nowrap; }
      .zv-explore-person span,.zv-explore-activity span { display:block; margin-top:3px; color:#9d9688; font-size:9px; line-height:1.4; }
      .zv-explore-status { margin:0 0 10px; color:#F5D67A; font-size:10px; line-height:1.5; }
      .zv-explore-empty { grid-column:1/-1; padding:16px; border:1px dashed rgba(212,175,55,.3); border-radius:9px; color:#C9C2B4; font-size:10px; text-align:center; }
      .zv-explore-assets { margin-top:14px; padding:14px; border:1px solid rgba(212,175,55,.35); border-radius:12px; background:#090909; }
      .zv-explore-assets h3 { margin:0 0 10px; color:#F5D67A; font-size:12px; letter-spacing:.4px; }
      .zv-explore-asset-group { margin-top:12px; }
      .zv-explore-asset-group h4 { margin:0 0 7px; color:#D4AF37; font-size:10px; }
      .zv-explore-asset-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
      .zv-explore-asset-card { min-width:0; position:relative; overflow:hidden; padding:9px; border:1px solid rgba(212,175,55,.24); border-radius:9px; background:#111; }
      .zv-explore-asset-image { display:grid; width:100%; height:86px; place-items:center; object-fit:cover; border-radius:6px; background:#080808; color:#D4AF37; font-size:34px; }
      .zv-explore-asset-card strong,.zv-explore-asset-card span { display:block; overflow:hidden; margin-top:6px; text-overflow:ellipsis; white-space:nowrap; }
      .zv-explore-asset-card strong { color:#F5F0E6; font-size:10px; }
      .zv-explore-asset-card span { color:#C9C2B4; font-size:9px; }
      .zv-explore-limited-badge { position:absolute; top:14px; left:14px; padding:4px 6px; border-radius:4px; background:#D4AF37; color:#080808 !important; font-size:8px !important; font-weight:900; }
      .zv-explore-asset-link { display:block; width:100%; margin-top:8px; padding:7px; border:1px solid #D4AF37; border-radius:6px; background:transparent; color:#F5D67A; cursor:pointer; font:inherit; font-size:9px; text-align:center; text-decoration:none; }
      @media(max-width:1050px) { .zv-explore-columns { grid-template-columns:minmax(0,1fr) 190px; } }
      @media(max-width:760px) { .zv-explore-columns { grid-template-columns:1fr; } .zv-explore-aside { grid-template-columns:repeat(2,minmax(0,1fr)); } }
      @media(max-width:520px) { .zv-explore-grid,.zv-explore-aside { grid-template-columns:1fr; } .zv-explore-hero { min-height:200px; padding:15px; } }
    `;
    document.head.appendChild(style);
  }

  private build(): void {
    this.root = document.createElement('div');
    this.root.className = 'zv-explore-root';
    this.root.innerHTML = `
      <label class="zv-explore-search">
        <span aria-hidden="true">⌕</span>
        <input type="search" placeholder="Buscar salas, estilos y más..." aria-label="Buscar salas, estilos y más..." />
      </label>
      <div class="zv-explore-status" role="status" hidden></div>
      <div class="zv-explore-columns">
        <main class="zv-explore-main">
          <section class="zv-explore-hero" aria-label="Mundo más visitado de hoy"></section>
          <section>
            <div class="zv-explore-section-head"><h3>ENCUENTRA TU LUGAR</h3></div>
            <div class="zv-explore-filters" aria-label="Filtrar mundos"></div>
            <div class="zv-explore-grid"></div>
          </section>
          <section class="zv-explore-assets">
            <h3>MODELOS 3D PÚBLICOS</h3>
            <div class="zv-explore-assets-list"></div>
          </section>
        </main>
        <aside class="zv-explore-aside">
          <section class="zv-explore-panel"><h3>TU GENTE</h3><div class="zv-explore-online-list"></div></section>
          <section class="zv-explore-panel"><h3>ESTÁ PASANDO</h3><div class="zv-explore-activity-list"></div></section>
        </aside>
      </div>
    `;
    this.hero = this.root.querySelector('.zv-explore-hero') as HTMLDivElement;
    this.filterList = this.root.querySelector('.zv-explore-filters') as HTMLDivElement;
    this.worldGrid = this.root.querySelector('.zv-explore-grid') as HTMLDivElement;
    this.onlineList = this.root.querySelector('.zv-explore-online-list') as HTMLDivElement;
    this.activityList = this.root.querySelector('.zv-explore-activity-list') as HTMLDivElement;
    this.status = this.root.querySelector('.zv-explore-status') as HTMLDivElement;

    const input = this.root.querySelector<HTMLInputElement>('input[type="search"]');
    input?.addEventListener('input', () => {
      this.search = input.value.trim().toLocaleLowerCase();
      this.renderWorldCards();
      this.renderPublicAssets();
    });

    filters.forEach((filter) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'zv-explore-filter';
      button.textContent = filter;
      button.addEventListener('click', () => {
        this.filter = filter;
        this.renderFilters();
        this.renderWorldCards();
      });
      this.filterList?.appendChild(button);
    });
  }

  private async load(): Promise<void> {
    this.loading = true;
    let worldService: typeof import('../services/worlds');
    try {
      worldService = await import('../services/worlds');
    } catch (error) {
      console.error('No se pudo iniciar el servicio de mundos.', error);
      this.notice = 'No se pudo conectar con los mundos de Firestore. Se muestra el mundo de prueba.';
      this.loaded = true;
      this.loading = false;
      this.renderData();
      return;
    }

    const [worldResult, peopleResult] = await Promise.allSettled([
      (async () => {
        try {
          await worldService.seedDemoWorldForOwner();
        } catch (error) {
          console.error('No se pudo crear el mundo de prueba en Firestore.', error);
          this.notice = 'No se pudo guardar el mundo de prueba. Se muestra una vista previa local.';
        }
        return worldService.getPublicWorlds();
      })(),
      worldService.getPublicProfiles(),
    ]);

    if (worldResult.status === 'fulfilled') {
      this.worlds = worldResult.value;
    } else {
      console.error('No se pudieron cargar los mundos públicos.', worldResult.reason);
      this.notice = 'No se pudieron cargar los mundos de Firestore. Se muestra el mundo de prueba.';
    }

    if (peopleResult.status === 'fulfilled') {
      this.people = peopleResult.value;
    } else {
      console.error('No se pudieron cargar los perfiles públicos.', peopleResult.reason);
      this.notice = [this.notice, 'No se pudo cargar la actividad de usuarios.']
        .filter(Boolean)
        .join(' ');
    }

    this.loaded = true;
    this.loading = false;
    this.renderData();
  }

  private renderData(): void {
    if (!this.root) return;
    if (this.status) {
      this.status.textContent = this.notice;
      this.status.hidden = !this.notice;
    }
    const worlds = this.worlds.length ? this.worlds : [DEMO_WORLD];
    this.renderHero(worlds[0]);
    this.renderFilters();
    this.renderWorldCards();
    this.renderPeople(worlds);
    this.renderActivity(worlds);
  }

  private async loadAssets(): Promise<void> {
    this.assetsLoading = true;
    this.assetsError = '';
    this.renderPublicAssets();
    try {
      this.assets = await getPublicAssets();
      this.assetsLoaded = true;
    } catch (error) {
      console.error('No se pudieron cargar los assets públicos de Explorar.', error);
      this.assetsError = error instanceof Error ? error.message : 'Error desconocido al cargar los assets.';
    } finally {
      this.assetsLoading = false;
      this.renderPublicAssets();
    }
  }

  private renderPublicAssets(): void {
    const container = this.root?.querySelector<HTMLDivElement>('.zv-explore-assets-list');
    if (!container) return;
    container.replaceChildren();
    if (this.assetsLoading) {
      container.textContent = 'Cargando modelos públicos…';
      return;
    }
    if (this.assetsError) {
      const error = document.createElement('p');
      error.className = 'zv-explore-status';
      error.textContent = this.assetsError;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'zv-explore-primary';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => void this.loadAssets());
      container.append(error, retry);
      return;
    }
    const assets = this.assets.filter((asset) => {
      const searchable = `${asset.title} ${asset.category} ${asset.ownerUsername}`.toLocaleLowerCase();
      return asset.visibility === 'public' && searchable.includes(this.search);
    });
    if (!assets.length) {
      container.textContent = 'Todavía no hay modelos públicos para mostrar.';
      return;
    }
    const grouped = new Map<AssetCategory, StudioAsset[]>();
    assets.forEach((asset) => {
      const categoryAssets = grouped.get(asset.category) ?? [];
      categoryAssets.push(asset);
      grouped.set(asset.category, categoryAssets);
    });
    grouped.forEach((categoryAssets, category) => {
      const group = document.createElement('section');
      group.className = 'zv-explore-asset-group';
      const heading = document.createElement('h4');
      heading.textContent = category;
      const grid = document.createElement('div');
      grid.className = 'zv-explore-asset-grid';
      categoryAssets.forEach((asset) => {
        const card = document.createElement('article');
        card.className = 'zv-explore-asset-card';
        const image = isR2ThumbnailUrl(asset.thumbnailUrl, asset.assetId)
          ? document.createElement('img')
          : document.createElement('div');
        image.className = 'zv-explore-asset-image';
        if (image instanceof HTMLImageElement) {
          image.src = asset.thumbnailUrl;
          image.alt = '';
          image.loading = 'lazy';
          image.onerror = () => { image.remove(); };
        } else {
          image.textContent = '✦';
        }
        const title = document.createElement('strong');
        title.textContent = asset.title;
        const owner = document.createElement('span');
        owner.textContent = `@${asset.ownerUsername} · $ZAVE ${asset.price}`;
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'zv-explore-asset-link';
        link.textContent = 'VER MODELO';
        link.addEventListener('click', () => this.openAssetModel(asset.assetId, link));
        card.append(image);
        if (asset.isLimitedEdition) {
          const badge = document.createElement('span');
          badge.className = 'zv-explore-limited-badge';
          badge.textContent = 'LIMITED EDITION';
          card.appendChild(badge);
        }
        card.append(title, owner, link);
        grid.appendChild(card);
      });
      group.append(heading, grid);
      container.appendChild(group);
    });
  }

  private openAssetModel(assetId: string, button: HTMLButtonElement): void {
    button.disabled = true;
    const tab = window.open('about:blank', '_blank');
    void getGLBUrl(assetId).then((url) => {
      if (!tab) throw new Error('El navegador bloqueó la nueva pestaña para abrir el modelo.');
      tab.opener = null;
      tab.location.href = url;
    }).catch((error: unknown) => {
      tab?.close();
      console.error(`No se pudo abrir el asset "${assetId}" desde Explorar.`, error);
      if (this.status) {
        this.status.textContent = error instanceof Error ? error.message : 'No se pudo abrir el modelo.';
        this.status.hidden = false;
      }
    }).finally(() => {
      button.disabled = false;
    });
  }

  private renderHero(world: World): void {
    if (!this.hero) return;
    this.hero.replaceChildren();
    const image = document.createElement('img');
    image.className = 'zv-explore-hero-image';
    image.src = world.imageUrl || DEMO_WORLD.imageUrl;
    image.alt = '';
    image.onerror = () => { image.src = DEMO_WORLD.imageUrl; };

    const content = document.createElement('div');
    content.className = 'zv-explore-hero-content';
    const eyebrow = document.createElement('div');
    eyebrow.className = 'zv-explore-eyebrow';
    eyebrow.textContent = '✦ EL MUNDO MÁS VISITADO DEL DÍA DE HOY';
    const title = document.createElement('h2');
    title.textContent = world.title;
    const description = document.createElement('p');
    description.className = 'zv-explore-copy';
    description.textContent = world.description;
    const meta = document.createElement('div');
    meta.className = 'zv-explore-hero-meta';
    meta.textContent = `Por @${world.ownerUsername} · ${world.visitsToday.toLocaleString()} visitas hoy · ${world.category}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'zv-explore-primary';
    button.textContent = 'Explorar la sala';
    button.addEventListener('click', () => void this.enterWorld(world, button));
    content.append(eyebrow, title, description, meta, button);
    this.hero.append(image, content);
  }

  private renderFilters(): void {
    this.filterList?.querySelectorAll<HTMLButtonElement>('.zv-explore-filter').forEach((button) => {
      button.classList.toggle('active', button.textContent === this.filter);
      button.setAttribute('aria-pressed', String(button.textContent === this.filter));
    });
  }

  private renderWorldCards(): void {
    if (!this.worldGrid) return;
    const worlds = (this.worlds.length ? this.worlds : [DEMO_WORLD]).filter((world) => {
      const matchesCategory = this.filter === 'Para ti' || world.category === this.filter;
      const searchable = `${world.title} ${world.description} ${world.ownerUsername} ${world.category}`.toLocaleLowerCase();
      return matchesCategory && searchable.includes(this.search);
    });
    this.worldGrid.replaceChildren();
    if (worlds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'zv-explore-empty';
      empty.textContent = 'No encontramos mundos con esos filtros.';
      this.worldGrid.appendChild(empty);
      return;
    }

    worlds.forEach((world) => {
      const card = document.createElement('article');
      card.className = 'zv-world-card';
      const image = document.createElement('img');
      image.className = 'zv-world-image';
      image.src = world.imageUrl || DEMO_WORLD.imageUrl;
      image.alt = `Imagen de ${world.title}`;
      image.loading = 'lazy';
      image.onerror = () => { image.src = DEMO_WORLD.imageUrl; };
      const body = document.createElement('div');
      body.className = 'zv-world-card-body';
      const title = document.createElement('h4');
      title.textContent = world.title;
      const owner = document.createElement('div');
      owner.className = 'zv-world-owner';
      owner.textContent = `por @${world.ownerUsername}`;
      const meta = document.createElement('div');
      meta.className = 'zv-world-card-meta';
      const category = document.createElement('span');
      category.textContent = world.category;
      const visitors = document.createElement('span');
      visitors.textContent = `◉ ${world.visitsToday.toLocaleString()} dentro`;
      meta.append(category, visitors);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'zv-explore-primary';
      button.textContent = 'Entrar';
      button.addEventListener('click', () => void this.enterWorld(world, button));
      body.append(title, owner, meta, button);
      card.append(image, body);
      this.worldGrid?.appendChild(card);
    });
  }

  private renderPeople(worlds: World[]): void {
    if (!this.onlineList) return;
    const online = this.people.filter((person) => person.isOnline);
    this.onlineList.replaceChildren();
    if (!online.length) {
      const empty = document.createElement('p');
      empty.className = 'zv-explore-muted';
      empty.textContent = 'No hay usuarios en línea por ahora.';
      this.onlineList.appendChild(empty);
      return;
    }
    online.slice(0, 8).forEach((person) => {
      const row = document.createElement('div');
      row.className = 'zv-explore-person';
      const dot = document.createElement('span');
      dot.className = 'zv-explore-online-dot';
      dot.setAttribute('aria-hidden', 'true');
      const details = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = `@${person.username}`;
      const worldName = worlds.find((world) => world.worldId === person.worldId)?.title ?? 'Explorando Zavotage';
      const status = document.createElement('span');
      status.textContent = `En ${worldName}`;
      details.append(name, status);
      row.append(dot, details);
      this.onlineList?.appendChild(row);
    });
  }

  private renderActivity(worlds: World[]): void {
    if (!this.activityList) return;
    const latest = [...worlds].sort((left, right) => this.dateValue(right.createdAt) - this.dateValue(left.createdAt)).slice(0, 5);
    this.activityList.replaceChildren();
    if (!latest.length) {
      const empty = document.createElement('p');
      empty.className = 'zv-explore-muted';
      empty.textContent = 'Todavía no hay actividad reciente.';
      this.activityList.appendChild(empty);
      return;
    }
    latest.forEach((world) => {
      const row = document.createElement('div');
      row.className = 'zv-explore-activity';
      const mark = document.createElement('span');
      mark.className = 'zv-explore-online-dot';
      mark.setAttribute('aria-hidden', 'true');
      const details = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = `@${world.ownerUsername} creó ${world.title}`;
      const time = document.createElement('span');
      time.textContent = this.relativeTime(world.createdAt);
      details.append(title, time);
      row.append(mark, details);
      this.activityList?.appendChild(row);
    });
  }

  private async enterWorld(world: World, button: HTMLButtonElement): Promise<void> {
    button.disabled = true;
    const originalText = button.textContent ?? 'Entrar';
    button.textContent = 'Abriendo...';
    try {
      if (!world.isDemo) {
        const worldService = await import('../services/worlds');
        await worldService.recordWorldVisit(world.worldId);
      }
      this.onOpenWorld(world.worldId);
    } catch (error) {
      console.error(`No se pudo registrar la visita al mundo "${world.worldId}".`, error);
      if (this.status) {
        this.status.textContent = 'No se pudo actualizar el contador de visitas; la sala se abrirá de todos modos.';
        this.status.hidden = false;
      }
      button.disabled = false;
      button.textContent = originalText;
      window.setTimeout(() => this.onOpenWorld(world.worldId), 1000);
    }
  }

  private dateValue(value: World['createdAt']): number {
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'string') return new Date(value).getTime() || 0;
    return value.toDate().getTime();
  }

  private relativeTime(value: World['createdAt']): string {
    const elapsed = Math.max(0, Date.now() - this.dateValue(value));
    const minutes = Math.floor(elapsed / 60_000);
    if (minutes < 1) return 'hace un momento';
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `hace ${days} día${days === 1 ? '' : 's'}`;
  }
}
