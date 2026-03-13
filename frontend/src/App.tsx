import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Accounts from "./pages/Accounts";
import Transactions from "./pages/Transactions";
import Calendar from "./pages/Calendar";
import NetWorth from "./pages/NetWorth";
import Goals from "./pages/Goals";
import AIAdvisor from "./pages/AIAdvisor";
import DebtPayoff from "./pages/DebtPayoff";
import Investments from "./pages/Investments";
import Markets from "./pages/Markets";
import SettingsPage from "./pages/SettingsPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/networth" element={<NetWorth />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/debt" element={<DebtPayoff />} />
          <Route path="/investments" element={<Investments />} />
          <Route path="/markets" element={<Markets />} />
          <Route path="/advisor" element={<AIAdvisor />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
