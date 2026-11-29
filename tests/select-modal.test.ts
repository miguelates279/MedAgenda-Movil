import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import type { SelectModalProps } from '../src/components/SelectModal';
import { tokens } from '../src/theme/tokens';

interface Element {
  type: string;
  props: Record<string, any>;
}

const compiled = ts.transpileModule(
  readFileSync(resolve('src/components/SelectModal.tsx'), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.React,
      esModuleInterop: true,
    },
  },
).outputText;

function descendants(element: Element): Element[] {
  const children = [
    element.props.children,
    element.props.ListHeaderComponent,
    element.props.ListEmptyComponent,
    element.props.ListFooterComponent,
  ].flat(Infinity);
  return [
    element,
    ...children
      .filter((child): child is Element => !!child && typeof child === 'object')
      .flatMap(descendants),
  ];
}

function fixture(options: Partial<SelectModalProps> = {}) {
  let cursor = 0;
  const cells: unknown[] = [];
  const calls: unknown[] = [];
  const react = {
    createElement: (type: string, props: object, ...children: unknown[]) => ({
      type,
      props: { ...props, children },
    }),
    useEffect: () => {},
    useState(initial: unknown) {
      const index = cursor++;
      if (!(index in cells)) cells[index] = initial;
      return [cells[index], (value: any) => {
        cells[index] = typeof value === 'function' ? value(cells[index]) : value;
      }];
    },
  };
  const imports: Record<string, unknown> = {
    react,
    'react-native': Object.fromEntries(
      ['FlatList', 'ActivityIndicator', 'Text', 'TextInput', 'View'].map(
        (name) => [name, name],
      ),
    ),
    './AppModal': { AppModal: 'AppModal' },
    './ModalViewport': { ModalViewport: 'ModalViewport' },
    './ClaySurface': { ClaySurface: 'ClaySurface', ClayPressable: 'ClayPressable' },
    './Button': { __esModule: true, default: 'Button' },
    '../theme/tokens': { tokens },
    '../theme/clay': { clayClasses: { inset: 'clay-inset' } },
  };
  const module = { exports: {} as { SelectModal: (props: SelectModalProps) => Element } };
  runInNewContext(compiled, {
    module,
    exports: module.exports,
    require: (name: string) => {
      assert.ok(Object.hasOwn(imports, name), `Unexpected dependency ${name}`);
      return imports[name];
    },
  });
  const props: SelectModalProps = {
    title: 'Selecciona un Estado / Departamento',
    items: [
      { label: 'Caldas', value: 1 },
      { label: 'Vichada', value: 2 },
    ],
    isOpen: true,
    onClose: () => calls.push('close'),
    onSelect: (value) => calls.push(value),
    ...options,
  };
  return {
    calls,
    props,
    render() {
      cursor = 0;
      return module.exports.SelectModal(props);
    },
  };
}

test('a multiline title and close stay outside the scrolling content in both modal modes', () => {
  for (const embedded of [false, true]) {
    const f = fixture({ embedded });
    const tree = f.render();
    const nodes = descendants(tree);
    const surface = nodes.find((node) => node.type === 'ClaySurface')!;
    const [header, list] = surface.props.children as Element[];
    assert.equal(list.type, 'FlatList');
    assert.match(header.props.className, /\bshrink-0\b/);
    assert.ok(!descendants(list).some((node) => node.props.accessibilityRole === 'header'));
    const title = descendants(header).find((node) => node.props.accessibilityRole === 'header')!;
    assert.equal(title.props.children[0], f.props.title);
    assert.equal(title.props.numberOfLines, undefined);
    assert.equal(title.props.ellipsizeMode, undefined);
    const close = descendants(header).find((node) => node.props.accessibilityRole === 'button')!;
    assert.equal(close.props.accessibilityLabel, `Cerrar ${f.props.title}`);
    assert.match(close.props.className, /\bmin-w-touch\b/);
    assert.match(close.props.className, /\bmin-h-touch\b/);
    close.props.onPress();
    assert.deepEqual(f.calls, ['close']);
  }
});

test('search remains scrollable and selecting the last filtered option still selects then closes', () => {
  const f = fixture();
  let list = descendants(f.render()).find((node) => node.type === 'FlatList')!;
  const search = descendants(list.props.ListHeaderComponent).find((node) => node.type === 'TextInput')!;
  search.props.onChangeText('VICH');
  list = descendants(f.render()).find((node) => node.type === 'FlatList')!;
  assert.equal(list.props.data.length, 1);
  assert.equal(list.props.data[0].label, 'Vichada');
  assert.equal(list.props.keyboardShouldPersistTaps, 'handled');
  assert.equal(list.props.keyboardDismissMode, 'on-drag');
  list.props.renderItem({ item: list.props.data[0] }).props.onPress();
  assert.deepEqual(f.calls, [2, 'close']);
});

test('multiple selection retains a scrollable confirmation footer and commits only on confirm', () => {
  const f = fixture({ multiple: true, selectedValue: [1] });
  let list = descendants(f.render()).find((node) => node.type === 'FlatList')!;
  const row = list.props.renderItem({ item: f.props.items[1] });
  row.props.onPress();
  assert.deepEqual(f.calls, []);
  list = descendants(f.render()).find((node) => node.type === 'FlatList')!;
  const confirm = descendants(list.props.ListFooterComponent).find((node) => node.type === 'Button')!;
  assert.equal(confirm.props.text, 'Confirmar (2)');
  confirm.props.onPress();
  assert.deepEqual(Array.from(f.calls[0] as number[]), [1, 2]);
  assert.equal(f.calls[1], 'close');
});
