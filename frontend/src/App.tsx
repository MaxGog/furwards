import { useEffect } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider } from './features/auth/AuthProvider'
import { SiteLayout } from './components/SiteLayout'
import { HomePage } from './pages/HomePage'
import { ResultsPage } from './pages/ResultsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { AdminPage } from './pages/AdminPage.tsx'
import './styles/app.css'

function RouteEffects() {
 const location = useLocation()

 useEffect(() => {
  if (location.hash) {
   const id = decodeURIComponent(location.hash.slice(1))
   requestAnimationFrame(() =>
       document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
   )
  } else {
   window.scrollTo({ top: 0, behavior: 'auto' })
  }

  if (location.pathname === '/results') {
   document.title = 'Результаты — Furwards'
  } else if (location.pathname === '/') {
   document.title = 'Furwards — CLAY AWARDS'
  }
 }, [location.pathname, location.hash])

 return null
}

export default function App() {
 return (
     <HashRouter>
      <AuthProvider>
       <RouteEffects />
       <Routes>
        <Route element={<SiteLayout />}>
         <Route path="/" element={<HomePage />} />
         <Route path="/results" element={<ResultsPage />} />
         <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/seasons/:seasonId" element={<AdminPage />} />
        <Route path="/admin/seasons/:seasonId/publish" element={<AdminPage />} />
        <Route path="/admin/fursonas" element={<AdminPage />} />
        <Route path="/admin/nominations" element={<AdminPage />} />
       </Routes>
      </AuthProvider>
     </HashRouter>
 )
}