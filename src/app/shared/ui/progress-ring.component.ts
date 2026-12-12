import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Circular progress indicator with its value as text; the ring itself is decorative. */
@Component({
  selector: 'app-progress-ring',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="ring"
      role="img"
      [attr.aria-label]="label() + ': ' + value() + ' %'"
      [style.width.px]="size()"
      [style.height.px]="size()"
    >
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient [attr.id]="gradientId" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="var(--accent)" />
            <stop offset="100%" stop-color="var(--highlight)" />
          </linearGradient>
        </defs>
        <circle class="track" cx="50" cy="50" r="42" />
        <circle
          class="bar"
          cx="50"
          cy="50"
          r="42"
          [attr.stroke]="'url(#' + gradientId + ')'"
          [attr.stroke-dasharray]="circumference"
          [attr.stroke-dashoffset]="offset()"
        />
      </svg>
      <span class="value" aria-hidden="true">{{ value() }}<small>%</small></span>
    </div>
  `,
  styles: `
    .ring {
      position: relative;
      display: grid;
      flex: 0 0 auto;
      place-items: center;
    }

    svg {
      position: absolute;
      inset: 0;
      transform: rotate(-90deg);
    }

    circle {
      fill: none;
      stroke-width: 9;
    }

    .track {
      stroke: var(--surface-sunken);
    }

    .bar {
      stroke-linecap: round;
      transition: stroke-dashoffset 500ms var(--ease);
    }

    .value {
      font-size: 1.5rem;
      font-variant-numeric: tabular-nums;
      font-weight: 750;
      letter-spacing: -0.03em;
    }

    .value small {
      margin-left: 1px;
      color: var(--muted);
      font-size: 0.8rem;
      font-weight: 600;
    }
  `,
})
export class ProgressRingComponent {
  private static nextId = 0;

  /** Percentage 0–100. */
  readonly value = input.required<number>();
  readonly label = input('Progrés');
  readonly size = input(112);

  protected readonly gradientId = `ring-gradient-${ProgressRingComponent.nextId++}`;
  protected readonly circumference = 2 * Math.PI * 42;
  protected readonly offset = computed(
    () => this.circumference * (1 - Math.min(100, Math.max(0, this.value())) / 100),
  );
}
