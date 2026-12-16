import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  FileEdit,
  MessageSquareCode,
  Bell,
  HelpCircle,
  History,
  RotateCcw,
  Save,
  Search,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Plus,
  Edit2,
  Eye,
  X,
  Sparkles,
} from 'lucide-react';
import {
  AppTextTemplate,
  AppTextTemplateVersion,
  FaqItem,
  FaqItemVersion,
  TextTemplateCategory,
} from '../../types';
import { adminApi } from '../../services/adminService';
import { ConfirmModal } from '../common/ConfirmModal';

interface AdminTextTemplatesCardProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  onUpdated?: () => void;
}

const SAMPLE_VARS: Record<string, string> = {
  code: '482910',
  ttlMinutes: '10',
  userName: 'Aminata Diallo',
  buyerName: 'Moussa Fall',
  sellerName: 'Fatou Ndiaye',
  senderName: 'Cheikh Diop',
  reviewerName: 'Awa Sarr',
  productTitle: 'Robe en soie vintage',
  orderNumber: 'RF-2026-1042',
  amount: '25000',
  sellerPayout: '20000',
  itemCount: '2',
  itemLabel: 'articles',
  statusLabel: 'En acheminement',
  reasonSuffix: ' : article indisponible',
  rating: '5',
  comment: 'Livraison rapide et article impeccable !',
  message: 'Bonjour, est-ce que cet article est toujours disponible ?',
};

function renderPreview(text: string | null | undefined): string {
  if (!text) return '';
  let out = text;
  Object.entries(SAMPLE_VARS).forEach(([key, val]) => {
    out = out.split(`{${key}}`).join(val);
  });
  return out;
}

export const AdminTextTemplatesCard: React.FC<AdminTextTemplatesCardProps> = ({
  isOpen,
  onToggleOpen,
  onUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<TextTemplateCategory>('OTP_SMS');
  const [templates, setTemplates] = useState<AppTextTemplate[]>([]);
  const [faqItems, setFaqItems] = useState<FaqItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Éditeur de modèle (AppTextTemplate)
  const [editingTemplate, setEditingTemplate] = useState<AppTextTemplate | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Historique des versions d'un modèle
  const [historyTemplate, setHistoryTemplate] = useState<AppTextTemplate | null>(null);
  const [templateVersions, setTemplateVersions] = useState<AppTextTemplateVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  // Éditeur FAQ depuis Maintenance
  const [isFaqModalOpen, setIsFaqModalOpen] = useState(false);
  const [editingFaq, setEditingFaq] = useState<FaqItem | null>(null);
  const [faqForm, setFaqForm] = useState({
    question: '',
    answer: '',
    category: 'Commandes',
    sortOrder: 1,
    isPublished: true,
  });
  const [savingFaq, setSavingFaq] = useState(false);

  // Historique des versions FAQ
  const [historyFaq, setHistoryFaq] = useState<FaqItem | null>(null);
  const [faqVersions, setFaqVersions] = useState<FaqItemVersion[]>([]);
  const [faqVersionsLoading, setFaqVersionsLoading] = useState(false);

  // Confirmation restauration
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tplRes, faqRes] = await Promise.all([
        adminApi.getTextTemplates(),
        adminApi.getMaintenanceFaq(),
      ]);
      if (tplRes.data?.data) setTemplates(tplRes.data.data);
      if (faqRes.data?.data) setFaqItems(faqRes.data.data);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || 'Impossible de charger les modèles de textes.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen, loadData]);

  const openEditTemplate = (tpl: AppTextTemplate) => {
    setEditingTemplate(tpl);
    setEditTitle(tpl.title || '');
    setEditBody(tpl.body || '');
    setEditSummary('');
    setFeedback(null);
  };

  const insertVariable = (varName: string) => {
    const token = `{${varName}}`;
    const textarea = bodyTextareaRef.current;
    if (!textarea) {
      setEditBody((prev) => `${prev}${token}`);
      return;
    }
    const start = textarea.selectionStart ?? editBody.length;
    const end = textarea.selectionEnd ?? editBody.length;
    const next = editBody.slice(0, start) + token + editBody.slice(end);
    setEditBody(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + token.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTemplate) return;
    if (!editBody.trim()) {
      setFeedback({ type: 'error', message: 'Le texte du modèle ne peut pas être vide.' });
      return;
    }
    setSavingTemplate(true);
    setFeedback(null);
    try {
      const res = await adminApi.updateTextTemplate(editingTemplate.templateKey, {
        title: editingTemplate.category !== 'OTP_SMS' ? editTitle.trim() : undefined,
        body: editBody.trim(),
        changeSummary: editSummary.trim() || undefined,
      });
      const updated = res.data?.data;
      if (updated) {
        setTemplates((prev) =>
          prev.map((item) => (item.templateKey === updated.templateKey ? updated : item))
        );
      }
      setFeedback({
        type: 'success',
        message:
          res.data?.message ||
          `Modèle « ${editingTemplate.label} » enregistré et appliqué immédiatement.`,
      });
      setEditingTemplate(null);
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || "Erreur lors de l'enregistrement du modèle.",
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const openTemplateHistory = async (tpl: AppTextTemplate) => {
    setHistoryTemplate(tpl);
    setVersionsLoading(true);
    try {
      const res = await adminApi.getTextTemplateVersions(tpl.templateKey);
      setTemplateVersions(res.data?.data || []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || "Impossible de charger l'historique des versions.",
      });
      setHistoryTemplate(null);
    } finally {
      setVersionsLoading(false);
    }
  };

  const askRestoreTemplateVersion = (tpl: AppTextTemplate, versionNumber: number) => {
    setConfirmState({
      title: `Revenir à la version ${versionNumber} ?`,
      message: `Le modèle « ${tpl.label} » retrouvera immédiatement le texte de la version ${versionNumber}. Une nouvelle version sera créée dans l'historique.`,
      confirmLabel: `Restaurer la version ${versionNumber}`,
      onConfirm: async () => {
        const res = await adminApi.restoreTextTemplateVersion(tpl.templateKey, versionNumber);
        const restored = res.data?.data;
        if (restored) {
          setTemplates((prev) =>
            prev.map((item) => (item.templateKey === restored.templateKey ? restored : item))
          );
        }
        setFeedback({
          type: 'success',
          message:
            res.data?.message ||
            `Version ${versionNumber} restaurée pour « ${tpl.label} » (active immédiatement).`,
        });
        setHistoryTemplate(null);
        onUpdated?.();
      },
    });
  };

  const handleOpenFaqEditor = (faq?: FaqItem) => {
    if (faq) {
      setEditingFaq(faq);
      setFaqForm({
        question: faq.question,
        answer: faq.answer,
        category: faq.category,
        sortOrder: faq.sortOrder,
        isPublished: faq.isPublished,
      });
    } else {
      setEditingFaq(null);
      setFaqForm({
        question: '',
        answer: '',
        category: 'Commandes',
        sortOrder: faqItems.length + 1,
        isPublished: true,
      });
    }
    setIsFaqModalOpen(true);
  };

  const handleSaveFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!faqForm.question.trim() || !faqForm.answer.trim()) {
      setFeedback({ type: 'error', message: 'La question et la réponse sont obligatoires.' });
      return;
    }
    setSavingFaq(true);
    setFeedback(null);
    try {
      if (editingFaq) {
        const res = await adminApi.updateMaintenanceFaq(editingFaq.id, faqForm);
        const updated = res.data?.data;
        if (updated) {
          setFaqItems((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        }
        setFeedback({
          type: 'success',
          message: res.data?.message || 'Question FAQ mise à jour et publiée immédiatement.',
        });
      } else {
        const res = await adminApi.createMaintenanceFaq(faqForm);
        const created = res.data?.data;
        if (created) {
          setFaqItems((prev) => [...prev, created]);
        }
        setFeedback({
          type: 'success',
          message: res.data?.message || 'Question FAQ ajoutée et publiée immédiatement.',
        });
      }
      setIsFaqModalOpen(false);
      onUpdated?.();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || "Erreur lors de l'enregistrement de la question FAQ.",
      });
    } finally {
      setSavingFaq(false);
    }
  };

  const openFaqHistory = async (faq: FaqItem) => {
    setHistoryFaq(faq);
    setFaqVersionsLoading(true);
    try {
      const res = await adminApi.getMaintenanceFaqVersions(faq.id);
      setFaqVersions(res.data?.data || []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.response?.data?.message || "Impossible de charger l'historique FAQ.",
      });
      setHistoryFaq(null);
    } finally {
      setFaqVersionsLoading(false);
    }
  };

  const askRestoreFaqVersion = (faq: FaqItem, versionNumber: number) => {
    setConfirmState({
      title: `Restaurer la version ${versionNumber} de cette question FAQ ?`,
      message: `La question et la réponse seront rétablies à leur état de la version ${versionNumber} et publiées immédiatement sur /faq.`,
      confirmLabel: `Restaurer la version ${versionNumber}`,
      onConfirm: async () => {
        const res = await adminApi.restoreMaintenanceFaqVersion(faq.id, versionNumber);
        const restored = res.data?.data;
        if (restored) {
          setFaqItems((prev) => prev.map((f) => (f.id === restored.id ? restored : f)));
        }
        setFeedback({
          type: 'success',
          message:
            res.data?.message || `Version ${versionNumber} de la FAQ restaurée immédiatement.`,
        });
        setHistoryFaq(null);
        onUpdated?.();
      },
    });
  };

  const filteredTemplates = templates.filter((t) => {
    if (t.category !== activeTab) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      t.label.toLowerCase().includes(q) ||
      (t.description || '').toLowerCase().includes(q) ||
      (t.title || '').toLowerCase().includes(q) ||
      t.body.toLowerCase().includes(q) ||
      t.templateKey.toLowerCase().includes(q)
    );
  });

  const filteredFaq = faqItems.filter((f) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      f.question.toLowerCase().includes(q) ||
      f.answer.toLowerCase().includes(q) ||
      f.category.toLowerCase().includes(q)
    );
  });

  const otpCount = templates.filter((t) => t.category === 'OTP_SMS').length;
  const notifCount = templates.filter((t) => t.category === 'NOTIFICATION').length;
  const helpCount = templates.filter((t) => t.category === 'HELP_PAGE').length;

  return (
    <div id="maintenance-templates-section" className="bg-white rounded-3xl border border-gray-200/80 shadow-xs overflow-hidden">
      <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
            <FileEdit className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-gray-900">
              Modèles de textes &amp; messages (OTP SMS, Notifications, FAQ &amp; Contact)
            </h2>
            <p className="text-[11px] text-gray-500">
              Corrigez les textes envoyés et les pages d&apos;aide sans redéploiement, avec prise en compte immédiate et retour arrière.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-2 cursor-pointer shrink-0 transition-colors ${
            isOpen
              ? 'bg-gray-100 hover:bg-gray-200 text-gray-800'
              : 'bg-purple-700 hover:bg-purple-800 text-white shadow-xs'
          }`}
        >
          <span>{isOpen ? 'Fermer les modèles' : 'Ouvrir les modèles'}</span>
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {isOpen && (
        <div className="p-6 space-y-5 text-xs">
          {feedback && (
            <div
              role="status"
              className={`p-3.5 rounded-2xl border font-bold flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>{feedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="px-2 py-0.5 rounded hover:bg-black/5 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* Barre d'onglets + recherche */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('OTP_SMS');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'OTP_SMS'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <MessageSquareCode className="w-4 h-4" />
                <span>SMS Code OTP ({otpCount})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('NOTIFICATION');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'NOTIFICATION'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Bell className="w-4 h-4" />
                <span>Notifications ({notifCount})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('HELP_PAGE');
                  setSearchQuery('');
                }}
                className={`px-3.5 py-2 rounded-xl font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  activeTab === 'HELP_PAGE'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <HelpCircle className="w-4 h-4" />
                <span>Pages d&apos;aide : FAQ &amp; Contact ({helpCount + faqItems.length})</span>
              </button>
            </div>

            <div className="relative w-full lg:w-72">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrer un modèle ou texte..."
                className="w-full h-9 pl-8 pr-3 rounded-xl bg-gray-50 border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-10 text-center text-gray-500 font-bold">
              Chargement des modèles...
            </div>
          ) : (
            <div className="space-y-6">
              {/* Liste des modèles AppTextTemplate de l'onglet actif */}
              <div className="grid grid-cols-1 gap-3">
                {filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.templateKey}
                    className="p-4 rounded-2xl border border-gray-200/80 bg-gray-50/50 hover:bg-white transition-colors space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-sm text-gray-900">{tpl.label}</span>
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black">
                            v{tpl.currentVersion}
                          </span>
                          <span className="text-[10px] font-mono text-gray-400">
                            {tpl.templateKey}
                          </span>
                        </div>
                        {tpl.description && (
                          <p className="text-[11px] text-gray-500">{tpl.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {tpl.currentVersion > 1 && (
                          <button
                            type="button"
                            onClick={() => askRestoreTemplateVersion(tpl, tpl.currentVersion - 1)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                            title={`Revenir à la version ${tpl.currentVersion - 1}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Version précédente</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openTemplateHistory(tpl)}
                          className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Historique</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditTemplate(tpl)}
                          className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Modifier</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-gray-200/70 space-y-1">
                      {tpl.title && (
                        <div className="font-bold text-gray-900">
                          <span className="text-[10px] uppercase text-gray-400 mr-1.5">Titre :</span>
                          {tpl.title}
                        </div>
                      )}
                      <div className="text-gray-700 whitespace-pre-wrap leading-relaxed">
                        {tpl.body}
                      </div>
                    </div>

                    {tpl.updatedByName && (
                      <div className="text-[10px] text-gray-400">
                        Dernière modification par <strong className="text-gray-600">{tpl.updatedByName}</strong>
                        {tpl.updatedAt ? ` le ${new Date(tpl.updatedAt).toLocaleString('fr-FR')}` : ''}
                      </div>
                    )}
                  </div>
                ))}

                {filteredTemplates.length === 0 && (
                  <div className="p-6 text-center text-gray-500 font-semibold border border-dashed border-gray-200 rounded-2xl">
                    Aucun modèle ne correspond à votre recherche.
                  </div>
                )}
              </div>

              {/* Section FAQ dynamique dans l'onglet Pages d'aide */}
              {activeTab === 'HELP_PAGE' && (
                <div className="pt-4 border-t border-gray-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-gray-900">
                        Questions &amp; Réponses de la FAQ ({filteredFaq.length})
                      </h3>
                      <p className="text-[11px] text-gray-500">
                        Chaque modification d&apos;une question/réponse est immédiatement visible sur <strong>/faq</strong> et versionnée pour permettre un retour arrière.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenFaqEditor()}
                      className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer self-start"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Ajouter une question FAQ</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {filteredFaq.map((f) => (
                      <div
                        key={f.id}
                        className="p-4 rounded-2xl border border-gray-200/80 bg-gray-50/40 hover:bg-white flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black uppercase">
                              {f.category}
                            </span>
                            <span className="text-[10px] text-gray-400 font-mono">
                              Question {f.id} &bull; Ordre {f.sortOrder}
                            </span>
                            {!f.isPublished && (
                              <span className="px-2 py-0.5 rounded bg-gray-200 text-gray-700 text-[10px] font-bold">
                                Masquée
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-gray-900 text-xs sm:text-sm">{f.question}</div>
                          <p className="text-gray-600 leading-relaxed whitespace-pre-wrap">{f.answer}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openFaqHistory(f)}
                            className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Historique</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenFaqEditor(f)}
                            className="px-3 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Modifier</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODALE ÉDITION MODÈLE */}
      {editingTemplate && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900">
                  Modifier : {editingTemplate.label}
                </h3>
                <p className="text-[11px] text-gray-500">
                  Version actuelle : v{editingTemplate.currentVersion} &bull; {editingTemplate.templateKey}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTemplate(null)}
                className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="p-6 space-y-4 text-xs">
              {editingTemplate.category !== 'OTP_SMS' && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Titre</label>
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                    placeholder="Titre du message ou de la section..."
                  />
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <label className="font-bold text-gray-700">
                    Texte du modèle *
                  </label>
                  {editingTemplate.category === 'OTP_SMS' && (
                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded-full">
                      La variable {'{code}'} est obligatoire
                    </span>
                  )}
                </div>

                {editingTemplate.availableVariables.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <span className="text-[10px] text-gray-500 font-bold">Variables disponibles :</span>
                    {editingTemplate.availableVariables.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => insertVariable(v)}
                        className="px-2 py-0.5 rounded-lg bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-800 font-mono text-[10px] font-bold cursor-pointer"
                      >
                        {`{${v}}`}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  ref={bodyTextareaRef}
                  rows={4}
                  required
                  value={editBody}
                  onChange={(e) => setEditBody(e.target.value)}
                  className="w-full p-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600 leading-relaxed"
                />
              </div>

              {/* Aperçu en direct */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Aperçu avec données d&apos;exemple</span>
                </div>
                {editingTemplate.category !== 'OTP_SMS' && editTitle && (
                  <div className="font-black text-gray-900">{renderPreview(editTitle)}</div>
                )}
                <div className="text-gray-700 whitespace-pre-wrap">{renderPreview(editBody)}</div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Note de version (optionnel)
                </label>
                <input
                  type="text"
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  placeholder="Ex : Correction orthographique / clarification du délai"
                  className="w-full h-10 px-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingTemplate(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingTemplate ? 'Enregistrement...' : 'Enregistrer et appliquer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE HISTORIQUE MODÈLE */}
      {historyTemplate && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-purple-700" />
                  <span>Historique : {historyTemplate.label}</span>
                </h3>
                <p className="text-[11px] text-gray-500">
                  Version active : v{historyTemplate.currentVersion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTemplate(null)}
                className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-xs">
              {versionsLoading ? (
                <div className="py-8 text-center text-gray-500 font-bold">
                  Chargement des versions...
                </div>
              ) : templateVersions.length === 0 ? (
                <div className="py-8 text-center text-gray-500">Aucune version enregistrée.</div>
              ) : (
                templateVersions.map((v) => {
                  const isCurrent = v.versionNumber === historyTemplate.currentVersion;
                  return (
                    <div
                      key={v.id}
                      className={`p-4 rounded-2xl border space-y-2 ${
                        isCurrent
                          ? 'border-purple-300 bg-purple-50/40'
                          : 'border-gray-200 bg-gray-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-black">
                            Version {v.versionNumber}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              Version active
                            </span>
                          )}
                          <span className="text-[11px] text-gray-500">
                            {new Date(v.createdAt).toLocaleString('fr-FR')}
                            {v.createdByName ? ` • ${v.createdByName}` : ''}
                          </span>
                        </div>

                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => askRestoreTemplateVersion(historyTemplate, v.versionNumber)}
                            className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Revenir à cette version</span>
                          </button>
                        )}
                      </div>

                      {v.changeSummary && (
                        <div className="text-[11px] italic text-gray-600 flex items-center gap-1">
                          <Sparkles className="w-3 h-3 text-purple-600" />
                          <span>{v.changeSummary}</span>
                        </div>
                      )}

                      <div className="p-3 rounded-xl bg-white border border-gray-200/70 space-y-1">
                        {v.title && <div className="font-bold text-gray-900">{v.title}</div>}
                        <div className="text-gray-700 whitespace-pre-wrap">{v.body}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE CRÉATION / ÉDITION FAQ */}
      {isFaqModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-base font-black text-gray-900">
                {editingFaq ? `Modifier la question ${editingFaq.id}` : 'Nouvelle question FAQ'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFaqModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveFaq} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Catégorie *</label>
                  <input
                    type="text"
                    required
                    value={faqForm.category}
                    onChange={(e) => setFaqForm((prev) => ({ ...prev, category: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Ordre d&apos;affichage</label>
                  <input
                    type="number"
                    value={faqForm.sortOrder}
                    onChange={(e) =>
                      setFaqForm((prev) => ({ ...prev, sortOrder: Number(e.target.value) || 0 }))
                    }
                    className="w-full h-10 px-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Question *</label>
                <input
                  type="text"
                  required
                  value={faqForm.question}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, question: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Réponse *</label>
                <textarea
                  rows={5}
                  required
                  value={faqForm.answer}
                  onChange={(e) => setFaqForm((prev) => ({ ...prev, answer: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <label className="flex items-center gap-2 font-bold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={faqForm.isPublished}
                  onChange={(e) =>
                    setFaqForm((prev) => ({ ...prev, isPublished: e.target.checked }))
                  }
                  className="rounded text-purple-700 focus:ring-purple-600"
                />
                <span>Publiée immédiatement sur la page /faq</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsFaqModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={savingFaq}
                  className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-black inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingFaq ? 'Enregistrement...' : 'Enregistrer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* MODALE HISTORIQUE FAQ */}
      {historyFaq && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-gray-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-purple-700" />
                  <span>Historique FAQ : Question {historyFaq.id}</span>
                </h3>
                <p className="text-[11px] text-gray-500">{historyFaq.question}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryFaq(null)}
                className="p-1.5 rounded-xl hover:bg-gray-100 text-gray-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-3 text-xs">
              {faqVersionsLoading ? (
                <div className="py-8 text-center text-gray-500 font-bold">
                  Chargement des versions...
                </div>
              ) : faqVersions.length === 0 ? (
                <div className="py-8 text-center text-gray-500">Aucune version enregistrée.</div>
              ) : (
                faqVersions.map((v, idx) => {
                  const isCurrent = idx === 0;
                  return (
                    <div
                      key={v.id}
                      className={`p-4 rounded-2xl border space-y-2 ${
                        isCurrent
                          ? 'border-purple-300 bg-purple-50/40'
                          : 'border-gray-200 bg-gray-50/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-purple-700 text-white text-[10px] font-black">
                            Version {v.versionNumber}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              Version active
                            </span>
                          )}
                          <span className="text-[11px] text-gray-500">
                            {new Date(v.createdAt).toLocaleString('fr-FR')}
                            {v.createdByName ? ` • ${v.createdByName}` : ''}
                          </span>
                        </div>

                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => askRestoreFaqVersion(historyFaq, v.versionNumber)}
                            className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Revenir à cette version</span>
                          </button>
                        )}
                      </div>

                      {v.changeSummary && (
                        <div className="text-[11px] italic text-gray-600">{v.changeSummary}</div>
                      )}

                      <div className="p-3 rounded-xl bg-white border border-gray-200/70 space-y-1">
                        <div className="font-bold text-gray-900">{v.question}</div>
                        <div className="text-gray-700 whitespace-pre-wrap">{v.answer}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <ConfirmModal
        isOpen={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        variant="warning"
        loading={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmState(null);
        }}
        onConfirm={async () => {
          if (!confirmState) return;
          setConfirmBusy(true);
          try {
            await confirmState.onConfirm();
          } catch (err: any) {
            setFeedback({
              type: 'error',
              message: err?.response?.data?.message || 'Échec de la restauration.',
            });
          } finally {
            setConfirmBusy(false);
            setConfirmState(null);
          }
        }}
      />
    </div>
  );
};
