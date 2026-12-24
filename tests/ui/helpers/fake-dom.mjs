// A very small stand-in for the browser DOM: enough to run the view helpers in Node and
// see whether data ended up as text or as elements. Setting markup from a string throws.
class FakeText {
  constructor(text) {
    this.textContent = text;
  }
}

export class FakeElement {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.attributes = new Map();
    this.listeners = new Map();
    this.style = {};
  }

  append(...nodes) {
    this.children.push(...nodes);
  }

  replaceChildren(...nodes) {
    this.children = nodes;
  }

  setAttribute(name, value) {
    this.attributes.set(name, value);
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  focus() {
    fakeDocument.activeElement = this;
  }

  scrollIntoView() {}

  addEventListener(type, listener) {
    this.listeners.set(type, listener);
  }

  get textContent() {
    return this.children.map((child) => child.textContent).join('');
  }

  set textContent(text) {
    this.children = [new FakeText(text)];
  }

  set innerHTML(value) {
    throw new Error(`Markup was set from a string: ${value}`);
  }
}

export const fakeDocument = {
  activeElement: null,
  createElement: (tag) => new FakeElement(tag),
  createElementNS: (_namespace, tag) => new FakeElement(tag),
  createTextNode: (text) => new FakeText(text),
};

/** Every element in the tree, the root included. */
export function elementsIn(node) {
  if (!(node instanceof FakeElement)) return [];
  return [node, ...node.children.flatMap(elementsIn)];
}
