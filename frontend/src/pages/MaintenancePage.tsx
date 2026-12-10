import React from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Wrench, LogOut, ShieldCheck } from 'lucide-react';
import { Logo } from '../components/Logo';
import { DEFAULT_MAINTENANCE_MESSAGE } from '../utils/platformStatus';

interface MaintenancePageProps {
  message?: string | null;
  loading?: boolean;
  onCheckAvailability: () => void;
  isAuthenticated?: boolean;
  userName?: string | null;
  onLogout?: () => void;
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({
  message,
  loading = false,
  onCheckAvailability,
  isAuthenticated = false,
  userName,
  onLogout,
}) => {
  const displayMessage =
    message && message.trim().length > 0 ? message.trim() : DEFAULT_MAINTENANCE_MESSAGE;

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col items-center justify-center px-4 py-12 text-center">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-gray-150 shadow-xl p-8 sm:p-10 space-y-6">
        <div className="flex justify-center">
          <Logo size="lg" />
        </div>

        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
          <Wrench className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-black text-gray-900">
            Maintenance en cours
          </h1>
          <p className="text-sm text-gray-600 leading-relaxed whitespace-pre-line">
            {displayMessage}
          </p>
        </div>

        {isAuthenticated && userName && (
          <div className="text-xs text-gray-500 bg-gray-50 border border-gray-200 rounded-2xl px-4 py-2.5">
            Connecté en tant que <strong className="text-gray-800">{userName}</strong>
          </div>
        )}

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onCheckAvailability}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-sm transition-all shadow-md shadow-purple-700/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Vérification...' : 'Vérifier la disponibilité'}</span>
          </button>

          {isAuthenticated && onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-sm transition-all cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          ) : (
            <Link
              to="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm transition-all"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Connexion admin</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
