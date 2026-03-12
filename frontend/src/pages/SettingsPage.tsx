import ConnectAccount from "../components/ConnectAccount";

export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-slate-900 p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white">Settings</h2>
        <p className="mt-1 text-sm text-slate-400">
          Connect accounts and manage preferences.
        </p>
      </div>

      {/* Connected Accounts */}
      <section className="bg-slate-800 rounded-xl border border-slate-700 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-white">
              Bank Accounts
            </h3>
            <p className="text-sm text-slate-400 mt-0.5">
              Link bank accounts via Plaid to sync balances and transactions.
            </p>
          </div>
          <ConnectAccount />
        </div>
      </section>
    </div>
  );
}
