import Wrapper from "../layouts/Wrapper";
import StudentAssignmentsArea from "../dashboard/student-dashboard/student-assignments/StudentAssignmentsArea";
import SEO from "../components/SEO";

interface Props {
  defaultTab?: "all" | "homework" | "test";
}

const StudentAssignments: React.FC<Props> = ({ defaultTab = "all" }) => {
  return (
    <Wrapper>
      <SEO pageTitle="Edunyte Student Assignments & Tests" />
      <StudentAssignmentsArea defaultTab={defaultTab} />
    </Wrapper>
  );
};

export default StudentAssignments;
