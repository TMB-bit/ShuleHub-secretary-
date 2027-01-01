import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'

const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const AnnouncementsList = lazy(() => import('./pages/announcements/AnnouncementsList'))
const EventsList = lazy(() => import('./pages/events/EventsList'))
const LibraryList = lazy(() => import('./pages/library/LibraryList'))
const StaffCommunication = lazy(() => import('./pages/StaffCommunication'))
const StudentsManagement = lazy(() => import('./pages/StudentsManagement'))
const StudentPromotion = lazy(() => import('./pages/StudentPromotion'))
const StudentRegistration = lazy(() => import('./pages/StudentRegistration'))
const TeacherAssignments = lazy(() => import('./pages/TeacherAssignments'))
const TimetableManagement = lazy(() => import('./pages/TimetableManagement'))
const ResultsRequests = lazy(() => import('./pages/ResultsRequests'))
const ExaminationManagement = lazy(() => import('./pages/ExaminationManagement'))
const TeacherPerformance = lazy(() => import('./pages/TeacherPerformance'))
const SettingsForm = lazy(() => import('./pages/settings/SettingsForm'))

function PageLoading() {
  return <main className="min-h-screen bg-slate-50 p-5"><div className="mx-auto max-w-5xl h-14 animate-pulse rounded-2xl bg-white" /></main>
}

export default function App() {
  const { isLoggedIn, loading, staff, token } = useAuth()
  const can = isLoggedIn
  if (loading) return <PageLoading />
  return (
    <BrowserRouter>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/login" element={isLoggedIn ? <Navigate to="/dashboard" replace /> : <Login />} />
          <Route path="/dashboard" element={isLoggedIn ? <Dashboard staff={staff} /> : <Navigate to="/login" replace />} />
          <Route path="/dashboard/announcements" element={can ? <AnnouncementsList /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/events" element={can ? <EventsList /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/library" element={can ? <LibraryList /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/staff-communication" element={can ? <StaffCommunication staff={staff} token={token} /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/students/register" element={can ? <StudentRegistration /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/students" element={can ? <StudentsManagement /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/students/promotion" element={can ? <StudentPromotion /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/student-registration" element={can ? <StudentRegistration /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/teacher-assignments" element={can ? <TeacherAssignments /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/timetable" element={can ? <TimetableManagement /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/results-requests" element={can ? <ResultsRequests /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/examinations" element={can ? <ExaminationManagement /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/teacher-performance" element={can ? <TeacherPerformance /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="/dashboard/settings" element={can ? <SettingsForm /> : <Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
          <Route path="*" element={<Navigate to={isLoggedIn ? '/dashboard' : '/login'} replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
