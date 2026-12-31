import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout";
import CommandPalette from "./components/CommandPalette";
import Dashboard from "./pages/Dashboard";
import Accounts from "./pages/Accounts";
import Assets from "./pages/Assets";
import Transactions from "./pages/Transactions";
import Calendar from "./pages/Calendar";
import NetWorth from "./pages/NetWorth";
import Goals from "./pages/Goals";
import AIAdvisor from "./pages/AIAdvisor";
import Bills from "./pages/Bills";
import Business from "./pages/Business";
import Companies from "./pages/Companies";
import Taxes from "./pages/Taxes";
import Credit from "./pages/Credit";
import LifeHome from "./pages/life/LifeHome";
import LifeGoals from "./pages/life/LifeGoals";
import LifeCalendar from "./pages/life/LifeCalendar";
import LifeDates from "./pages/life/LifeDates";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <BrowserRouter>
      <CommandPalette />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/assets" element={<Assets />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/networth" element={<NetWorth />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/bills" element={<Bills />} />
          <Route path="/business" element={<Business />} />
          <Route path="/companies" element={<Companies />} />
          <Route path="/taxes" element={<Taxes />} />
          <Route path="/credit" element={<Credit />} />
          <Route path="/advisor" element={<AIAdvisor />} />
          <Route path="/life" element={<LifeHome />} />
          <Route path="/life/goals" element={<LifeGoals />} />
          <Route path="/life/calendar" element={<LifeCalendar />} />
          <Route path="/life/dates" element={<LifeDates />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
