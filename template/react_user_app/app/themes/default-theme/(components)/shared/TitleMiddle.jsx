import TextReveal from "../animation/TextReveal";

const TitleMiddle = ({ title, subTitle, width, highlightTitle }) => {
  return (
    <div
      className={`title-middle mx-auto text-center title_mb ${width} px-2 sm:px-0`}
    >
      <TextReveal delay={0.2} duration={1.2} direction="top">
        <h2 className="title-design mb-2">
          {title} <span className="text-user-primary">{highlightTitle}</span>
        </h2>
      </TextReveal>
      <TextReveal delay={0.3} duration={1.3} direction="left">
        <p className="subTitle-design">{subTitle}</p>
      </TextReveal>
    </div>
  );
};

export default TitleMiddle;
