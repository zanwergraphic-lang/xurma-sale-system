export function createPageController(selector) {
  return { selector, mount(root = document) { return root.querySelector(selector); } };
}
