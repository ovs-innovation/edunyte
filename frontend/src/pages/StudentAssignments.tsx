import Wrapper from "../layouts/Wrapper";
import HeaderOne from "../layouts/headers/HeaderOne";
import FooterOne from "../layouts/footers/FooterOne";
import DashboardBreadcrumb from "../components/common/breadcrumb/DashboardBreadcrumb";
import StudentAssignmentsArea from "../dashboard/student-dashboard/student-assignments/StudentAssignmentsArea";
import SEO from "../components/SEO";

interface Props {
  defaultTab?: "all" | "homework" | "test";
}

const StudentAssignments: React.FC<Props> = ({ defaultTab = "all" }) => {
  return (
    <Wrapper>
      <SEO pageTitle="Edunyte Student Assignments & Tests" />
      <HeaderOne />
      <main className="main-area fix">
        <DashboardBreadcrumb />
        <StudentAssignmentsArea defaultTab={defaultTab} />
      </main>
      <FooterOne />
    </Wrapper>
  );
};

export default StudentAssignments;
