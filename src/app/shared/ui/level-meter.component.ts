import { Component, computed, input } from '@angular/core';
import { CompetencyLevel, levelName } from '../../domain/levels';

/** Four squares: filled when verified, outlined in amber when only declared. */
@Component({
  selector: 'app-level-meter',
  template: `
    <span class="level-meter" role="img" [attr.aria-label]="label()">
      @for (step of steps; track step) {
        <span
          [class.verified]="step <= verified()"
          [class.declared]="step > verified() && step <= declared()"
        ></span>
      }
    </span>
  `,
})
export class LevelMeterComponent {
  readonly verified = input.required<CompetencyLevel>();
  readonly declared = input<CompetencyLevel>(0);
  protected readonly steps = [1, 2, 3, 4];
  protected readonly label = computed(
    () =>
      `Nivell verificat: ${levelName(this.verified())}. Nivell declarat: ${levelName(this.declared())}.`,
  );
}
