export class InputManager {
    private keys: Set<string> = new Set();
    private isDragging = false;
    private lastX = 0;
    private lastY = 0;
    private dragDeltaX = 0;
    private dragDeltaY = 0;

    constructor() {
        window.addEventListener('keydown', (e) => {
            this.keys.add(e.code);
        });

        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.code);
        });

        window.addEventListener('blur', () => {
            this.keys.clear();
            this.isDragging = false;
        });

        window.addEventListener('mousedown', (e) => {
            if (e.button === 0) {
                this.isDragging = true;
                this.lastX = e.clientX;
                this.lastY = e.clientY;
            }
        });

        window.addEventListener('mouseup', () => {
            this.isDragging = false;
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;
            this.dragDeltaX += e.clientX - this.lastX;
            this.dragDeltaY += e.clientY - this.lastY;
            this.lastX = e.clientX;
            this.lastY = e.clientY;
        });
    }

    public isPressed(code: string): boolean {
        return this.keys.has(code);
    }

    public consumeDragDelta(): { dx: number; dy: number } {
        const dx = this.dragDeltaX;
        const dy = this.dragDeltaY;
        this.dragDeltaX = 0;
        this.dragDeltaY = 0;
        return { dx, dy };
    }

    public getMovementAxis(): { x: number; z: number } {
        let x = 0;
        let z = 0;

        if (this.isPressed('KeyW') || this.isPressed('ArrowUp')) z -= 1;
        if (this.isPressed('KeyS') || this.isPressed('ArrowDown')) z += 1;
        if (this.isPressed('KeyA') || this.isPressed('ArrowLeft')) x -= 1;
        if (this.isPressed('KeyD') || this.isPressed('ArrowRight')) x += 1;

        const length = Math.hypot(x, z);
        if (length > 0) {
            x /= length;
            z /= length;
        }

        return { x, z };
    }
}