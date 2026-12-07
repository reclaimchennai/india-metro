import React from 'react';
import { SUBURBAN } from '../core/build';
import type { Lang } from '../core/types';
import { CITIES } from '../cities';
import { loc, t } from '../core/i18n';
import { Icon } from './Icon';

interface Props {
  lang: Lang;
  currentId: string;
  onPick: (id: string) => void;
  onClose: () => void;
}

export const CityPicker: React.FC<Props> = ({ lang, currentId, onPick, onClose }) => (
  <>
    <div className="scrim" onClick={onClose} />
    <div className="modal">
      <div className="mhead">
        {t('city', lang)}
        <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      <div className="citygrid">
        {CITIES.map((c) => (
          <button
            key={c.id}
            className={`citycard${c.id === currentId ? ' on' : ''}`}
            onClick={() => onPick(c.id)}
          >
            <span>
              <div className="cityname">{loc(c.name, lang)}</div>
              <div className="citysub">
                {c.linesCount} {t('lines', lang)} · {c.stationsCount} {t('stations_count', lang)}
              </div>
            </span>
            <span className="agency">{c.agency}</span>
          </button>
        ))}
        {SUBURBAN && <a className="posters-link" href={`/suburban/delays/?city=${currentId}`}>{t('delays', lang)} <Icon name="arrow-right" /></a>}
        {!SUBURBAN && <a className="posters-link" href={`/builder/?city=${currentId}`}>{t('builder', lang)} <Icon name="arrow-right" /></a>}
        {!SUBURBAN && <a className="posters-link" href="/posters/">{t('posters', lang)} <Icon name="arrow-right" /></a>}
      </div>
    </div>
  </>
);
