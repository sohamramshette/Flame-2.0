export default function ContentPreview({ content }) {
  return (
    <div className="content-preview">
      {content.surrounding_context && (
        <div className="context-block">
          <span>CONTEXT</span>
          <p>{content.surrounding_context}</p>
        </div>
      )}
      <p className="extracted-content">{content.content}</p>
      <a className="source-link" href={content.source_reference.url} target="_blank" rel="noreferrer">
        Source: {content.source_reference.section} <span aria-hidden="true">↗</span>
      </a>
    </div>
  );
}