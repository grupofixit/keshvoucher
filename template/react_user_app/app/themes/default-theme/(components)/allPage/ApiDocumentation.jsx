import SectionReveal from "../animation/SectionReveal";
import TextReveal from "../animation/TextReveal";
import PageHeader from "../shared/PageHeader";
import ApiDocumentationClient from "./ApiDocumentationClient";

const ApiDocumentation = ({ pageData }) => {
  return (
    <div className="overflow-hidden">
      <TextReveal delay={0.2} duration={1.2} direction="left">
        <PageHeader title={pageData?.page?.name} />
      </TextReveal>

      <SectionReveal delay={0.3}>
        <ApiDocumentationClient />
      </SectionReveal>
    </div>
  );
};

export default ApiDocumentation;
