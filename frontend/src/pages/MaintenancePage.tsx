import React from 'react';
import { RefreshCw, Wrench } from 'lucide-react';
import { Logo } from '../components/Logo';
import { DEFAULT_MAINTENANCE_MESSAGE } from '../utils/platformStatus';

interface MaintenancePageProps {
  message?: string | null;
  loading?: boolean;
  onCheckAvailability: () => void;
}

export const MaintenancePage: React.FC<MaintenancePageProps> = ({
  message,
  loading = false,
  onCheckAvailability,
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

        <div className="pt-2">
          <button
            type="button"
            onClick={onCheckAvailability}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-sm transition-all shadow-md shadow-purple-700/20 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Vérification...' : 'Vérifier la disponibilité'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
