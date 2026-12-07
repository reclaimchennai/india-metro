import React, { useEffect, useState } from 'react';
import type { Lang } from '../core/types';
import { t } from '../core/i18n';
import { Icon } from './Icon';

/**
 * Offer to install the app, once. Shown after the visitor has used the map a
 * little (Android/Chrome: the browser's own install; iOS Safari: how to add it
 * to the Home Screen). Install or dismiss, and it never asks again.
 */

const KEY = 'metro2.install.asked';
const asked = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } };
const remember = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } };
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const iosSafari = () => /iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export const InstallPrompt: React.FC<{ lang: Lang; ready: boolean }> = ({ lang, ready }) => {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);
  const ios = iosSafari();

  useEffect(() => {
    if (asked() || standalone()) return;
    const on = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    const done = () => { remember(); setShow(false); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done); };
  }, []);

  // ask only once the visitor has had a moment with the map (e.g. planned a trip)
  useEffect(() => {
    if (!ready || asked() || standalone() || (!evt && !ios)) return;
    const id = window.setTimeout(() => setShow(true), 2500);
    return () => window.clearTimeout(id);
  }, [ready, evt, ios]);

  if (!show) return null;
  const close = () => { remember(); setShow(false); };
  const install = async () => {
    remember(); setShow(false);
    if (evt) { await evt.prompt(); await evt.userChoice.catch(() => null); }
  };
  return (
    <div className="install" role="dialog" aria-label={t('install_title', lang)}>
      <img src="/icon-192.png" alt="" width={40} height={40} />
      <div className="install-txt">
        <b>{t('install_title', lang)}</b>
        <span>{ios ? t('install_ios', lang) : t('install_body', lang)}</span>
      </div>
      {!ios && <button className="install-go" onClick={install}>{t('install_go', lang)}</button>}
      <button className="install-x" onClick={close} aria-label="Close"><Icon name="x" /></button>
    </div>
  );
};
