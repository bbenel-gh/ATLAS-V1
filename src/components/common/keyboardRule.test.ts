import { readdirSync, readFileSync, statSync } from 'fs';
import { basename, join, relative } from 'path';

/**
 * The keyboard rule (BUG-1, D-60, D-61): wherever someone types, the box sits
 * just above the keyboard, as in WhatsApp. Only Screen does that (it is a
 * KeyboardAwareScrollView), so:
 * - no other file may scroll on its own (ScrollView, FlatList,
 *   KeyboardAvoidingView from react-native), which would not follow the keyboard;
 * - every route that shows a typing box renders it inside Screen;
 * - every component with a typing box is known to this test, so a new one
 *   cannot slip past it.
 */

const repoRoot = join(__dirname, '..', '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

const files = ['app', 'src']
  .flatMap((d) => sourceFiles(join(repoRoot, d)))
  .map((full) => ({ path: relative(repoRoot, full).replace(/\\/g, '/'), text: readFileSync(full, 'utf8') }));

/** Components that contain a typing box. Each is shown inside Screen by its route. */
const TYPING = ['TextField', 'TextInput', 'SlotInput', 'CodeAndPin', 'YourTurn', 'WhyFlow', 'PhotoAnswer', 'OverviewQuestions', 'OnboardingFlow', 'ExamPaper', 'ClassesPage', 'PupilsPage', 'FlagsPage', 'AiUsagePage'];
/** Components with a typing box that render their own Screen. */
const OWN_SCREEN = ['PinLock', 'AdminSignIn'];

const SCROLLERS = ['ScrollView', 'FlatList', 'SectionList', 'KeyboardAvoidingView'];

/** Value imports (not `type X`) from react-native. */
function reactNativeValueImports(text: string): string[] {
  const blocks = text.match(/import\s*\{([^}]*)\}\s*from\s*'react-native'/g) ?? [];
  return blocks.flatMap((b) =>
    (b.match(/\{([^}]*)\}/)?.[1] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && !s.startsWith('type ')),
  );
}

const renders = (text: string, name: string) => new RegExp(`<${name}[\\s/>]`).test(text);

describe('keyboard rule: every typing box sits above the keyboard', () => {
  it('finds the source files', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('Screen is the keyboard-aware scroll view on every phone (D-62)', () => {
    const screen = files.find((f) => f.path === 'src/components/common/Screen.tsx');
    // Android with the keyboard library: the library's scroll view follows the keyboard.
    expect(screen?.text).toMatch(/<KeyboardAware(ScrollView)?[\s>]/);
    // iPhone: React Native's own keyboard handling keeps the focused box in view.
    expect(screen?.text).toMatch(/automaticallyAdjustKeyboardInsets/);
    // Android without the library's native part: the page shrinks above the keyboard.
    expect(screen?.text).toMatch(/<KeyboardAvoidingView[\s>]/);
  });

  it.each(files.filter((f) => f.path !== 'src/components/common/Screen.tsx').map((f) => [f.path, f.text]))(
    '%s does not scroll on its own',
    (_, text) => {
      expect(reactNativeValueImports(text).filter((n) => SCROLLERS.includes(n))).toEqual([]);
      expect(SCROLLERS.filter((n) => renders(text, n))).toEqual([]);
    },
  );

  it('every component with a typing box is known to this rule', () => {
    const unknown = files
      .filter((f) => f.path.startsWith('src/components/') && ['TextField', 'TextInput', 'SlotInput'].some((n) => renders(f.text, n)))
      .map((f) => basename(f.path).replace(/\.tsx?$/, ''))
      .filter((name) => !TYPING.includes(name) && !OWN_SCREEN.includes(name));
    expect(unknown).toEqual([]);
  });

  it('components that bring their own Screen really do', () => {
    for (const name of OWN_SCREEN) {
      const file = files.find((f) => basename(f.path) === `${name}.tsx`);
      expect(file && renders(file.text, 'Screen')).toBe(true);
    }
  });

  it.each(files.filter((f) => f.path.startsWith('app/')).map((f) => [f.path, f.text]))(
    '%s shows any typing box inside Screen',
    (_, text) => {
      const typing = TYPING.filter((n) => renders(text, n));
      if (typing.length > 0) expect(renders(text, 'Screen')).toBe(true);
    },
  );
});
