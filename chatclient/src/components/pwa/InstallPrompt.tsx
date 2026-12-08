import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { X, Download, Share, Plus } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

/**
 * PWA Install Prompt Component
 * Shows a banner prompting users to install the app
 */
export function InstallPrompt() {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  // A dismissal is remembered for 7 days
  const [isDismissed, setIsDismissed] = useState(() => {
    try {
      const dismissed = localStorage.getItem('pwa-install-dismissed');
      if (!dismissed) return false;
      const sevenDays = 7 * 24 * 60 * 60 * 1000;
      return Date.now() - parseInt(dismissed, 10) < sevenDays;
    } catch {
      return false;
    }
  });
  const [showIOSInstructions, setShowIOSInstructions] = useState(false);

  const handleDismiss = () => {
    setIsDismissed(true);
    localStorage.setItem('pwa-install-dismissed', Date.now().toString());
  };

  const handleInstall = async () => {
    const success = await install();
    if (success) {
      setIsDismissed(true);
    }
  };

  const handleIOSInstall = () => {
    setShowIOSInstructions(true);
  };

  // Don't show if already installed or dismissed
  if (isInstalled || isDismissed) {
    return null;
  }

  // Don't show if not installable and not iOS
  if (!isInstallable && !isIOS) {
    return null;
  }

  // iOS Instructions Modal
  if (showIOSInstructions) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
        <div className="bg-white rounded-lg shadow-xl max-w-sm mx-4 p-6">
          <div className="flex justify-between items-start mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              {t('pwa.installOnIOS', 'Install Konnek')}
            </h3>
            <button
              onClick={() => setShowIOSInstructions(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                <span className="text-brand-600 font-medium">1</span>
              </div>
              <div>
                <p className="text-gray-700">
                  {t('pwa.iosStep1', 'Tap the Share button')}
                </p>
                <Share className="w-5 h-5 text-blue-500 mt-1" />
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                <span className="text-brand-600 font-medium">2</span>
              </div>
              <div>
                <p className="text-gray-700">
                  {t('pwa.iosStep2', 'Scroll down and tap "Add to Home Screen"')}
                </p>
                <div className="flex items-center gap-2 mt-1 text-gray-600">
                  <Plus className="w-4 h-4" />
                  <span className="text-sm">{t('pwa.addToHomeScreen', 'Add to Home Screen')}</span>
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-brand-100 flex items-center justify-center flex-shrink-0">
                <span className="text-brand-600 font-medium">3</span>
              </div>
              <p className="text-gray-700">
                {t('pwa.iosStep3', 'Tap "Add" to install')}
              </p>
            </div>
          </div>

          <button
            onClick={() => setShowIOSInstructions(false)}
            className="w-full mt-6 px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors"
          >
            {t('common.gotIt', 'Got it')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 left-4 right-4 md:left-auto md:right-4 md:max-w-sm z-50 animate-slide-up">
      <div className="bg-white rounded-lg shadow-lg border border-gray-200 p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-brand-100 flex items-center justify-center flex-shrink-0">
            <Download className="w-5 h-5 text-brand-600" />
          </div>

          <div className="flex-1 min-w-0">
            <h4 className="font-medium text-gray-900">
              {t('pwa.installTitle', 'Install Konnek')}
            </h4>
            <p className="text-sm text-gray-600 mt-0.5">
              {t('pwa.installDescription', 'Install for a better experience with notifications and calls')}
            </p>

            <div className="flex gap-2 mt-3">
              <button
                onClick={isIOS ? handleIOSInstall : handleInstall}
                className="px-3 py-1.5 bg-brand-600 text-white text-sm font-medium rounded-lg hover:bg-brand-700 transition-colors"
              >
                {t('pwa.install', 'Install')}
              </button>
              <button
                onClick={handleDismiss}
                className="px-3 py-1.5 text-gray-600 text-sm font-medium hover:text-gray-800 transition-colors"
              >
                {t('common.notNow', 'Not now')}
              </button>
            </div>
          </div>

          <button
            onClick={handleDismiss}
            className="text-gray-400 hover:text-gray-600 flex-shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
