// A single abort signal owns each widget's local and document listeners.
export function listeners(signal) {
  return (target, type, handler, capture = false) => {
    target.addEventListener(type, handler, { capture, signal });
  };
}

export function emit(target, type, detail) {
  target.dispatchEvent(new CustomEvent(type, { bubbles:true, detail }));
}

export function focusVisible(...targets) {
  for (const node of targets) {
    if (!node?.isConnected || node.disabled || !node.getClientRects().length || node.closest('[inert]')) continue;
    node.focus({ preventScroll:true });
    if (node.ownerDocument.activeElement === node) return;
  }
}
