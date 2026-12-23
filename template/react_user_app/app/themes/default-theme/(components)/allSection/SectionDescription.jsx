const SectionDescription = ({ description }) => {
  if (!description) return null;

  return (
    <div className="section_space_py bg-[rgba(116,69,255,0.04)]">
      <div className="custom-container mx-auto">
        <div
          className="inner-html-box"
          dangerouslySetInnerHTML={{ __html: description }}
        />
      </div>
    </div>
  );
};

export default SectionDescription;
