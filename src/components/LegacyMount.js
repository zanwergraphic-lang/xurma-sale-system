import legacyDocument from "../pages/LegacyMarkup.html?raw";

export function mountLegacyMarkup(root = document.querySelector("#app")) {
  const parsed = new DOMParser().parseFromString(legacyDocument, "text/html");
  let markup = parsed.body?.innerHTML || "";
  markup = markup.replace(/(src|href)="(background\.jpg|logo[2456]\.png)"/g, '$1="/assets/$2"');
  root.innerHTML = markup;
  return root;
}
