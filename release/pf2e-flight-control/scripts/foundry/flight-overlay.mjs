import { arrowRotationForRelativeTurn } from '../core/flight-fan.mjs';
import { getCellCenterPoint } from './token-adapter.mjs';

export class FlightOverlay {
  constructor() {
    this.container = null;
    this.directionMarker = null;
    this.clickHandler = null;
  }

  ensureContainer() {
    if (this.container?.destroyed === false) return this.container;
    const layer = canvas?.controls;
    if (typeof layer?.addChild !== 'function') return null;
    this.container = new PIXI.Container();
    this.container.name = 'pf2e-flight-control-overlay';
    layer.addChild(this.container);
    return this.container;
  }

  clear() {
    if (this.container) this.container.removeChildren().forEach(child => child.destroy());
    this.directionMarker = null;
  }

  destroy() {
    this.clear();
    this.container?.parent?.removeChild(this.container);
    this.container?.destroy();
    this.container = null;
  }

  render(fan, onSelect, fanHeading = 2, origin = null) {
    this.clear();
    const container = this.ensureContainer();
    if (!container) return;

    this.updateDirectionMarker(origin, fanHeading);

    if (!fan?.cells?.length) return;

    const cellSize = canvas.grid.size;
    const squares = new PIXI.Graphics();
    squares.beginFill(0x0b3d25, 0.52);
    for (const cell of fan.cells) {
      const point = getCellCenterPoint(cell);
      if (!point) continue;
      squares.drawRect(
        point.x - cellSize / 2 + 1,
        point.y - cellSize / 2 + 1,
        cellSize - 2,
        cellSize - 2
      );
    }
    squares.endFill();
    container.addChild(squares);

    for (const cell of fan.cells) {
      const point = getCellCenterPoint(cell);
      if (!point) continue;
      const style = new PIXI.TextStyle({
        fill: '#ffe080',
        fontFamily: 'Arial',
        fontSize: Math.max(18, canvas.grid.size / 2),
        align: 'center',
        fontWeight: 'bold',
        stroke: '#102d1d',
        strokeThickness: 4
      });
      const relativeTurn = (cell.heading - fanHeading + 8) % 8;
      const text = new PIXI.Text('⇧', style);
      text.anchor.set(0.5);
      text.position.set(point.x, point.y);
      text.rotation = arrowRotationForRelativeTurn(relativeTurn, fanHeading);
      text.eventMode = 'static';
      text.cursor = 'pointer';
      text.on('pointerover', () => this.showTooltip(cell, text));
      text.on('pointerout', () => this.hideTooltip());
      text.on('pointerdown', event => event?.stopPropagation?.());
      text.on('pointertap', event => {
        event?.stopPropagation?.();
        event?.preventDefault?.();
        if (event?.button !== 0) return;
        onSelect?.(cell);
      });
      if (cell.options.length > 1) {
        const dot = new PIXI.Graphics();
        dot.beginFill(0xf1c86b).drawCircle(0, 0, 3).endFill();
        dot.position.set(point.x + canvas.grid.size * 0.28, point.y - canvas.grid.size * 0.28);
        container.addChild(dot);
      }
      container.addChild(text);
    }
    if (this.directionMarker) {
      container.setChildIndex(this.directionMarker, container.children.length - 1);
    }
  }

  updateDirectionMarker(origin, fanHeading) {
    if (!origin || !this.container || this.container.destroyed) return;
    if (!this.directionMarker) {
      this.directionMarker = new PIXI.Text('⇧', new PIXI.TextStyle({
        fill: '#66e5ff',
        stroke: '#071a22',
        strokeThickness: 5,
        fontFamily: 'Arial',
        fontSize: Math.max(20, canvas.grid.size * 0.46),
        fontWeight: 'bold',
        align: 'center'
      }));
      this.directionMarker.anchor.set(0.5);
      this.container.addChild(this.directionMarker);
    }
    this.directionMarker.position.set(origin.x, origin.y);
    this.directionMarker.rotation = arrowRotationForRelativeTurn(0, fanHeading);
    this.container.setChildIndex(this.directionMarker, this.container.children.length - 1);
  }

  showTooltip(cell, target) {
    const tooltip = document.querySelector('#pf2e-flight-control-tooltip');
    if (!tooltip) return;
    tooltip.innerHTML = `
      <strong>${cell.direction} ${cell.remainingMovement} ft remaining</strong>
      <div>Cost ${cell.cost} ft · elevation ${cell.elevation} ft · ${cell.turns} turns</div>
      <div>${cell.path.map(p => `(${p.x},${p.y})`).join(' → ')}</div>`;
    tooltip.hidden = false;
  }

  hideTooltip() {
    const tooltip = document.querySelector('#pf2e-flight-control-tooltip');
    if (tooltip) tooltip.hidden = true;
  }
}
