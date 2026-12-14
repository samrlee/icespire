// Keep sharing user-initiated. Send the page URL only, never an image
// file or the query/fragment from the reader's current page.
export function paintingShare(widget: HTMLElement) {
  const button = widget.querySelector('button')!;
  const label = button.querySelector('span')!;
  const feedback = widget.querySelector<HTMLElement>('.share-feedback')!;
  const status = feedback.querySelector('span')!;
  const input = feedback.querySelector('input')!;
  let painting: ShareData | undefined;
  let nativeShare = false;
  let timer: number | undefined;

  function reset() {
    clearTimeout(timer);
    feedback.hidden = true;
    input.hidden = true;
    status.textContent = '';
  }

  function action(native: boolean) {
    nativeShare = native;
    const text = native ? 'Share' : 'Copy link';
    button.toggleAttribute('data-copy', !native);
    label.textContent = text;
    button.setAttribute('aria-label', text);
    button.title = text;
  }

  input.addEventListener('click', () => input.select());
  widget.addEventListener('keydown', event => {
    if (input.hidden || event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    button.focus();
    reset();
  });
  widget.addEventListener('focusout', event => {
    if (!widget.contains(event.relatedTarget as Node | null)) reset();
  });
  button.addEventListener('click', async () => {
    const data = painting;
    if (!data?.url) return;
    reset();
    if (nativeShare) {
      try {
        await navigator.share(data);
      } catch (error) {
        if (painting !== data || (error instanceof DOMException && error.name === 'AbortError')) return;
        // A failed share mustn't overwrite the reader's clipboard.
        action(false);
        feedback.hidden = false;
        status.textContent = 'Sharing unavailable. Choose Copy link.';
        timer = window.setTimeout(reset, 4000);
      }
      return;
    }

    try {
      await navigator.clipboard.writeText(data.url);
      if (painting !== data) return;
      feedback.hidden = false;
      status.textContent = 'Link copied';
      timer = window.setTimeout(reset, 2200);
    } catch {
      if (painting !== data) return;
      feedback.hidden = input.hidden = false;
      status.textContent = 'Copy this link';
      input.value = data.url;
      input.focus({ preventScroll: true });
      input.select();
    }
  });

  return (path?: string, title?: string) => {
    reset();
    widget.hidden = !path;
    painting = path ? { title, url: new URL(path, location.origin).href } : undefined;
    if (painting) {
      action(typeof navigator.share === 'function' && (!navigator.canShare || navigator.canShare(painting)));
    }
  };
}
