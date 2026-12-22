import { useEffect, useRef } from "react";

function Lightbox({ items, index, onClose, onNavigate }) {
  const item = items[index];
  const dialog = useRef(null);

  useEffect(() => {
    const element = dialog.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog ref={dialog} className="lightbox" aria-label="Gallery viewer" onCancel={(event) => {
      event.preventDefault();
      onClose();
    }} onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }} onKeyDown={(event) => {
      if (event.key === "ArrowRight") onNavigate((index + 1) % items.length);
      if (event.key === "ArrowLeft") onNavigate((index - 1 + items.length) % items.length);
    }}>
      <button type="button" className="lightbox__btn lightbox__close" onClick={onClose} aria-label="Close lightbox">
        &times;
      </button>
      <button
        className="lightbox__btn lightbox__prev"
        type="button"
        onClick={() => onNavigate((index - 1 + items.length) % items.length)}
        aria-label="Previous image"
      >
        &#8249;
      </button>
      <img className="lightbox__img" src={item.image} alt={item.title} />
      <button
        className="lightbox__btn lightbox__next"
        type="button"
        onClick={() => onNavigate((index + 1) % items.length)}
        aria-label="Next image"
      >
        &#8250;
      </button>
      <p className="lightbox__caption" aria-live="polite">
        {item.title} &mdash; {index + 1} / {items.length}
      </p>
    </dialog>
  );
}

export default Lightbox;
