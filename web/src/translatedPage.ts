/**
 * Browser translation (Google Translate in Chrome) replaces text nodes with its own elements. React then removes or
 * inserts beside a node that has moved, the browser throws, and the whole app disappears. Here such a call does what
 * it still can instead. See https://github.com/facebook/react/issues/11538.
 */
export function surviveTranslation() {
  const { removeChild, insertBefore } = Node.prototype;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode === this) return removeChild.call(this, child) as T;
    // The translated copy stands where the text was.
    const copy = child.parentNode;
    if (copy && this.contains(copy)) copy.removeChild(child);
    return child;
  };
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T {
    // A moved text now sits inside a translated copy: go beside that copy.
    let place = before;
    while (place && place.parentNode !== this) place = place.parentNode;
    return insertBefore.call(this, node, place) as T;
  };
}
