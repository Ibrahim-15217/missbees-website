function GalleryCard({ item, onOpen }) {
  const content = (
    <>
      <img src={item.image} alt="" loading="lazy" />
      <span className="g-card__overlay">
        <span className="g-card__title">{item.title}</span>
      </span>
    </>
  );
  return onOpen ? (
    <button type="button" className="g-card" aria-label={`Open image: ${item.title}`} onClick={onOpen}>{content}</button>
  ) : (
    <span className="g-card">{content}</span>
  );
}

export default GalleryCard;
