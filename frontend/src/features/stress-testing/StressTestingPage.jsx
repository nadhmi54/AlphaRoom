import { useState } from 'react';
import PageShell from '../../components/PageShell/PageShell.jsx';
import OverviewSection from './OverviewSection.jsx';
import ProfilesSection from './ProfilesSection.jsx';
import ScenariosSection from './ScenariosSection.jsx';
import BanksSection from './BanksSection.jsx';
import ResultsSection from './ResultsSection.jsx';
import ValidationSection from './ValidationSection.jsx';
import AiLabSection from './AiLabSection.jsx';
import StressSimulatorSection from './StressSimulatorSection.jsx';
import './StressTestingPage.css';

const SECTIONS = [
  { id: 'overview', label: 'Vue d’ensemble', Section: OverviewSection },
  { id: 'profiles', label: 'Profils', Section: ProfilesSection },
  { id: 'scenarios', label: 'Scénarios', Section: ScenariosSection },
  { id: 'banks', label: 'Banques', Section: BanksSection },
  { id: 'results', label: 'Résultats', Section: ResultsSection },
  { id: 'validation', label: 'Validation & traçabilité', Section: ValidationSection },
  { id: 'ai-lab', label: 'Labo IA · Stage 3', Section: AiLabSection },
  { id: 'stress-sim', label: 'Simulateur de scénarios', Section: StressSimulatorSection },
];

/**
 * Dashboard Stress Testing Phase 9 (M10/M11) + consultation du labo IA
 * (Phase 2B), réservé au meneur de jeu.
 *
 * Huit sections en lecture seule, branchées uniquement sur les routes GET du
 * backend. L'interface ne recalcule rien : elle affiche les valeurs, devises,
 * unités, statuts et hashes renvoyés par l'API. La section « Labo IA » sert
 * le snapshot figé des scopes A/B/C ; le « Simulateur de scénarios » filtre
 * côté client la grille figée du scope E (matrice 7 cibles × 7 entrées par
 * banque — 64 LEI réels conventionnels et 11 banques islamiques réelles
 * ALRAJHI/DIB/KFH + ALINMA/ALBILAD/ADIB/SIB/BOUBYAN/QIB/MASRAF/ALBARAKA
 * + option agrégée, scénario islamique S6 : baselines réelles 2015–2025,
 * NPL pic historique, 5 familles entraînées sur le panneau poolé réel —,
 * bouton « Prédire » sans calcul). Aucun modèle n'est exécuté.
 */
export default function StressTestingPage() {
  const [active, setActive] = useState('overview');
  const current = SECTIONS.find((section) => section.id === active) ?? SECTIONS[0];
  const Section = current.Section;
  const index = SECTIONS.findIndex((section) => section.id === current.id);

  return (
    <PageShell
      wide
      eyebrow="Phase 9 · M10 / M11"
      title="Stress Testing"
      subtitle="Résultats de résistance bancaire en lecture seule. Accès réservé au meneur de jeu."
    >
      <div className="ar-st__meta">
        <span className="ar-st__status is-calculated">Lecture seule</span>
        <span className="ar-st__status is-not-applicable">Résultats non additifs</span>
        <span className="ar-st__status is-partial">Alias F-16 exclus par défaut</span>
        <span className="ar-st__status is-unavailable">F-53 = validation uniquement</span>
      </div>

      <div className="ar-st__tabs" role="tablist" aria-label="Sections Stress Testing">
        {SECTIONS.map((section) => (
          <button
            key={section.id}
            type="button"
            role="tab"
            id={`st-tab-${section.id}`}
            aria-selected={section.id === active}
            aria-controls={`st-panel-${section.id}`}
            className={section.id === active ? 'is-active' : ''}
            onClick={() => setActive(section.id)}
          >
            {section.label}
          </button>
        ))}
      </div>

      <p className="ar-st__section-index">
        Section {index + 1} sur {SECTIONS.length}
      </p>

      <div
        id={`st-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`st-tab-${current.id}`}
      >
        <Section />
      </div>
    </PageShell>
  );
}
