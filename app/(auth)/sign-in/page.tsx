export default function SignInPage() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="text-center space-y-1">
          <h1 className="text-lg font-semibold text-slate-900">Sign in to TimeTrack</h1>
          <p className="text-xs text-slate-500">GitHub OAuth will be connected after Auth.js setup.</p>
        </div>
        <button
          disabled
          className="w-full rounded-lg bg-slate-900 text-white py-2.5 text-sm font-medium opacity-60 cursor-not-allowed"
        >
          Continue with GitHub (pending setup)
        </button>
      </div>
    </main>
  );
}
