import { Outlet } from 'react-router-dom'
import { TopNav } from './TopNav'
import { SideNav } from './SideNav'

export default function Layout() {
  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-background">
      <TopNav />
      <div className="flex flex-1 overflow-hidden relative">
        <SideNav />
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
