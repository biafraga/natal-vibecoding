import { themes } from './theme';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

/** Cuida dos botões e textos em HTML (a barrinha embaixo e a dica em cima). */
export class Controls {
  private readonly root = $<HTMLElement>('#controles');
  private readonly hint = $<HTMLElement>('#dica');
  private readonly step = $<HTMLElement>('#etapa');
  private readonly soundButton = $<HTMLButtonElement>('#som');
  private readonly chips: HTMLButtonElement[];

  constructor(handlers: { theme: (i: number) => void; next: () => void; replay: () => void; sound: () => void }) {
    const container = $<HTMLElement>('#temas');
    this.chips = themes.map((theme, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tema';
      button.title = `${theme.name} (${i + 1})`;
      button.setAttribute('aria-label', `Tema ${theme.name}`);
      button.setAttribute('aria-keyshortcuts', String(i + 1));
      button.style.setProperty('--chip-bg', theme.background);
      button.style.setProperty('--chip-ink', theme.ink);
      button.style.setProperty('--chip-ribbon', theme.ribbon);
      const icon = document.createElement('span');
      icon.className = 'mini';
      icon.setAttribute('aria-hidden', 'true');
      button.append(icon);
      button.addEventListener('click', () => handlers.theme(i));
      container.append(button);
      return button;
    });
    $<HTMLButtonElement>('#passo').addEventListener('click', handlers.next);
    $<HTMLButtonElement>('#reembrulhar').addEventListener('click', handlers.replay);
    this.soundButton.addEventListener('click', handlers.sound);
  }

  applyTheme(index: number) {
    const theme = themes[index];
    const root = document.documentElement;
    root.style.setProperty('--background', theme.background);
    root.style.setProperty('--foreground', theme.ink);
    root.style.setProperty('--accent', theme.ribbon);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.background);
    this.chips.forEach((chip, i) => chip.setAttribute('aria-pressed', String(i === index)));
  }

  setSound(on: boolean) {
    this.soundButton.setAttribute('aria-pressed', String(on));
    this.soundButton.title = on ? 'Som ligado (M)' : 'Som desligado (M)';
  }

  setHint(text: string, step = '') {
    if (this.hint.textContent !== text) {
      this.hint.textContent = text;
      this.hint.classList.remove('nudge');
    }
    this.step.textContent = step;
  }

  /** Faz a dica dar um pulinho, pra chamar atenção. */
  nudge() {
    this.hint.classList.remove('nudge');
    void this.hint.offsetWidth;
    this.hint.classList.add('nudge');
  }

  reveal(ready: boolean) {
    this.root.inert = !ready;
    document.documentElement.classList.toggle('ready', ready);
  }
}
