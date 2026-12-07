import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { mayOpen } from './access.js';
import { useAuth } from './auth.jsx';
import Shell from './Shell.jsx';
import { Loading } from './ui.jsx';
import { ChangePassword, ForgotPassword, Login, ResetPassword } from './pages/Auth.jsx';

const L = (loader, name) => lazy(() => loader().then(m => ({ default: m[name] })));
const Home = L(() => import('./pages/Home.jsx'), 'Home');
const Sessions = L(() => import('./pages/Academic.jsx'), 'Sessions');
const SessionDetail = L(() => import('./pages/Academic.jsx'), 'SessionDetail');
const SemesterDetail = L(() => import('./pages/Academic.jsx'), 'SemesterDetail');
const CalendarReview = L(() => import('./pages/Calendar.jsx'), 'CalendarReview');
const CalendarEvents = L(() => import('./pages/Calendar.jsx'), 'CalendarEvents');
const Syllabus = L(() => import('./pages/Syllabus.jsx'), 'Syllabus');
const MyCourses = L(() => import('./pages/Courses.jsx'), 'MyCourses');
const CourseDetail = L(() => import('./pages/Courses.jsx'), 'CourseDetail');
const Teachers = L(() => import('./pages/Teachers.jsx'), 'Teachers');
const TeacherProfile = L(() => import('./pages/Teachers.jsx'), 'TeacherProfile');
const TeacherSync = L(() => import('./pages/Teachers.jsx'), 'TeacherSync');
const Students = L(() => import('./pages/Students.jsx'), 'Students');
const StudentDetail = L(() => import('./pages/Students.jsx'), 'StudentDetail');
const StudentImport = L(() => import('./pages/StudentImport.jsx'), 'StudentImport');
const ImportReview = L(() => import('./pages/StudentImport.jsx'), 'ImportReview');
const Corrections = L(() => import('./pages/Students.jsx'), 'Corrections');
const MyRecord = L(() => import('./pages/Students.jsx'), 'MyRecord');
const RoutineView = L(() => import('./pages/Routine.jsx'), 'RoutineView');
const RoutineBuilder = L(() => import('./pages/RoutineBuilder.jsx'), 'RoutineBuilder');
const Exams = L(() => import('./pages/Exams.jsx'), 'Exams');
const TeacherClasses = L(() => import('./pages/Classes.jsx'), 'TeacherClasses');
const ClassDetail = L(() => import('./pages/Classes.jsx'), 'ClassDetail');
const StudentClasses = L(() => import('./pages/Classes.jsx'), 'StudentClasses');
const Bookings = L(() => import('./pages/Classes.jsx'), 'Bookings');
const TakeAttendance = L(() => import('./pages/Attendance.jsx'), 'TakeAttendance');
const MyAttendance = L(() => import('./pages/Attendance.jsx'), 'MyAttendance');
const AssessmentTable = L(() => import('./pages/Assessment.jsx'), 'AssessmentTable');
const MyAssessment = L(() => import('./pages/Assessment.jsx'), 'MyAssessment');
const Chat = L(() => import('./pages/Chat.jsx'), 'Chat');
const Notices = L(() => import('./pages/Notices.jsx'), 'Notices');
const NoticeDetail = L(() => import('./pages/Notices.jsx'), 'NoticeDetail');
const Notifications = L(() => import('./pages/Notifications.jsx'), 'Notifications');
const Profile = L(() => import('./pages/Notifications.jsx'), 'Profile');
const Feedback = L(() => import('./pages/Feedback.jsx'), 'Feedback');
const FeedbackInbox = L(() => import('./pages/Feedback.jsx'), 'FeedbackInbox');
const Reports = L(() => import('./pages/Reports.jsx'), 'Reports');
const Approvals = L(() => import('./pages/Admin.jsx'), 'Approvals');
const Users = L(() => import('./pages/Admin.jsx'), 'Users');
const Settings = L(() => import('./pages/Settings.jsx'), 'Settings');
const Audit = L(() => import('./pages/Admin.jsx'), 'Audit');
const Monitoring = L(() => import('./pages/Admin.jsx'), 'Monitoring');
const Backups = L(() => import('./pages/Admin.jsx'), 'Backups');
const PrintStudents = L(() => import('./pages/Print.jsx'), 'PrintStudents');
const PrintRoutine = L(() => import('./pages/Print.jsx'), 'PrintRoutine');
const PrintExams = L(() => import('./pages/Print.jsx'), 'PrintExams');
const PrintAttendance = L(() => import('./pages/Print.jsx'), 'PrintAttendance');

function NotFound() {
  return <div className="empty"><h1>Page not found</h1><p>The page you opened does not exist or was moved.</p></div>;
}

function NotAllowed() {
  return <div className="empty"><h1>Not available for your account</h1><p>This page belongs to another role. <Link to="/">Go to your dashboard</Link></p></div>;
}

export default function App() {
  const { loading, user } = useAuth();
  const location = useLocation();
  if (loading) return <Loading text="Starting…" />;

  if (!user) {
    return (
      <Routes>
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="/reset" element={<ResetPassword />} />
        <Route path="*" element={<Login from={location.pathname + location.search} />} />
      </Routes>
    );
  }
  if (user.must_change_password) return <ChangePassword forced />;

  // A page of another role shows a short notice instead of its frame (the server refuses its data anyway).
  const page = el => <Suspense fallback={<Loading />}>{mayOpen(user, location.pathname) ? el : <NotAllowed />}</Suspense>;
  return (
    <Routes>
      <Route path="/print/students" element={page(<PrintStudents />)} />
      <Route path="/print/routine" element={page(<PrintRoutine />)} />
      <Route path="/print/exams" element={page(<PrintExams />)} />
      <Route path="/print/attendance/:offeringId" element={page(<PrintAttendance />)} />
      <Route element={<Shell />}>
        <Route index element={page(<Home />)} />
        <Route path="student" element={page(<Home />)} />
        <Route path="login" element={<Navigate to="/" replace />} />
        <Route path="sessions" element={page(<Sessions />)} />
        <Route path="control/sessions" element={<Navigate to="/sessions" replace />} />
        <Route path="sessions/:id" element={page(<SessionDetail />)} />
        <Route path="semesters/:id" element={page(<SemesterDetail />)} />
        <Route path="calendar" element={page(<CalendarEvents />)} />
        <Route path="calendar/:id" element={page(<CalendarReview />)} />
        <Route path="syllabus" element={page(<Syllabus />)} />
        <Route path="courses" element={page(<MyCourses />)} />
        <Route path="courses/:id" element={page(<CourseDetail />)} />
        <Route path="courses/:id/:tab" element={page(<CourseDetail />)} />
        <Route path="teachers" element={page(<Teachers />)} />
        <Route path="teachers/:id" element={page(<TeacherProfile />)} />
        <Route path="admin/teachers" element={page(<TeacherSync />)} />
        <Route path="students" element={page(<Students />)} />
        <Route path="students/import" element={page(<StudentImport />)} />
        <Route path="students/import/:id" element={page(<ImportReview />)} />
        <Route path="students/corrections" element={page(<Corrections />)} />
        <Route path="students/:id" element={page(<StudentDetail />)} />
        <Route path="student/profile" element={page(<MyRecord />)} />
        <Route path="student/attendance" element={page(<MyAttendance />)} />
        <Route path="student/assessment" element={page(<MyAssessment />)} />
        <Route path="student/classes" element={page(<StudentClasses />)} />
        <Route path="routine" element={page(<RoutineView />)} />
        <Route path="routine/builder" element={page(<RoutineBuilder />)} />
        <Route path="routines/exam" element={page(<Exams />)} />
        <Route path="teacher/classes" element={page(<TeacherClasses />)} />
        <Route path="teacher/classes/:id" element={page(<ClassDetail />)} />
        <Route path="classes/:id" element={page(<ClassDetail />)} />
        <Route path="teacher/bookings" element={page(<Bookings />)} />
        <Route path="attendance/:offeringId" element={page(<TakeAttendance />)} />
        <Route path="assessment/:offeringId" element={page(<AssessmentTable />)} />
        <Route path="rooms" element={page(<Chat />)} />
        <Route path="rooms/:id" element={page(<Chat />)} />
        <Route path="notices" element={page(<Notices />)} />
        <Route path="notices/:id" element={page(<NoticeDetail />)} />
        <Route path="notifications" element={page(<Notifications />)} />
        <Route path="profile" element={page(<Profile />)} />
        <Route path="feedback" element={page(<Feedback />)} />
        <Route path="admin/feedback" element={page(<FeedbackInbox />)} />
        <Route path="reports" element={page(<Reports />)} />
        <Route path="admin/approvals" element={page(<Approvals />)} />
        <Route path="admin/users" element={page(<Users />)} />
        <Route path="admin/settings" element={page(<Settings />)} />
        <Route path="admin/audit" element={page(<Audit />)} />
        <Route path="admin/monitoring" element={page(<Monitoring />)} />
        <Route path="admin/backups" element={page(<Backups />)} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
