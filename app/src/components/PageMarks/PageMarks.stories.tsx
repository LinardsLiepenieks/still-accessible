import type { Meta, StoryObj } from "@storybook/react-vite";
import { MarkKey, PageMarks, type Mark } from "./PageMarks.tsx";

const marks: Mark[] = [
  {
    n: 1,
    kind: "carried",
    box: { x: 40, y: 30, w: 300, h: 40 },
    title: "1.4.3 · carried from turn 1",
    lines: ["Element has insufficient color contrast of 3.68.", "html > body > header > a", "color-contrast"],
    href: "#",
  },
  { n: 2, kind: "new", box: { x: 40, y: 120, w: 200, h: 120 }, title: "1.1.1 · new, on a new element", lines: ["Image has no alt text.", "html > body > main > img", "image-alt"], href: "#" },
  {
    n: 3,
    kind: "regression",
    box: { x: 400, y: 120, w: 160, h: 44 },
    title: "4.1.2 · new, on an element that was there",
    lines: ["Button has no accessible name.", "html > body > main > button", "button-name"],
    href: "#",
  },
  {
    n: 4,
    kind: "fixed-next",
    box: { x: 400, y: 200, w: 120, h: 24 },
    title: "2.4.4 · fixed in turn 3",
    lines: ["The link reads “Learn more”.", "html > body > main > a", "link-text-generic"],
    href: "#",
  },
  {
    n: 5,
    kind: "removed-next",
    box: { x: 600, y: 30, w: 80, h: 80 },
    title: "1.1.1 · gone with its element in turn 3",
    lines: ["SVG has no accessible name.", "html > body > header > svg", "svg_graphics_labelled"],
    href: "#",
  },
];

const meta: Meta<typeof PageMarks> = {
  component: PageMarks,
  decorators: [
    (S) => (
      <div style={{ position: "relative", width: 720, height: 300, margin: 32, background: "#fff", border: "1px solid var(--sel)" }}>
        <S />
      </div>
    ),
  ],
};
export default meta;
type Story = StoryObj<typeof PageMarks>;

/** Every kind of mark, at full size; hover one for its details. */
export const AllKinds: Story = { args: { marks, scale: 1 } };
/** As in the Turn view: a 1280px page scaled to a column. */
export const Scaled: Story = { args: { marks, scale: 0.41 } };
export const Key: StoryObj<typeof MarkKey> = { render: () => <MarkKey kinds={marks.map((m) => m.kind)} /> };
