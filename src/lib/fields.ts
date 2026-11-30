import { z } from "zod";

export const statuses = ["confirmée", "déclarée", "estimée", "à vérifier", "inconnue", "sans objet"] as const;
export const datum = z.object({
  value: z.union([z.number().finite().min(-1e9).max(1e9), z.string().max(3000), z.null()]),
  status: z.enum(statuses),
});
export const dataSchema = z.record(z.string().max(120), datum);
export type Data = z.infer<typeof dataSchema>;
export type Status = typeof statuses[number];
export type Row = {id: string; cells: Data};
export type Field = {id: string; label: string; kind: "number" | "date" | "text" | "select"; hint: string; min?: number; max?: number; step?: string; options?: string[]};
export type Section = {title: string; note: string; fields: Field[]};

const n = (id: string, label: string, hint: string, min = 0, max = 1e8, step = "0.01"): Field => ({id,label,hint,kind:"number",min,max,step});
const p = (id: string, label: string, hint: string, max = 100) => n(id,label,hint,0,max);
const t = (id: string, label: string, hint: string): Field => ({id,label,hint,kind:"text"});
const d = (id: string, label: string, hint: string): Field => ({id,label,hint,kind:"date"});
const s = (id: string, label: string, hint: string, ...options: string[]): Field => ({id,label,hint,kind:"select",options});
const yn = (id: string, label: string, hint: string) => s(id,label,hint,"Oui","Non");
const amountList = (items: [string,string][], hint: string) => items.map(([id,label])=>n(id,label,hint));
const estimate = "Hypothèse modifiable. Le montant doit être confirmé auprès du professionnel ou sur le justificatif.";
const annual = "Montant annuel du contrat, du dernier appel de charges ou de votre devis. Saisir 0 si le poste est absent.";
const evidence = "À rapprocher d’une pièce justificative. Le statut renseigne la fiabilité du dossier.";

export const property: Section[] = [
  {title:"Bien immobilier",note:"Les données déclarées restent modifiables après réception de l’acte et des diagnostics.",fields:[
    t("address","Adresse",evidence), n("area","Surface Carrez (m²)","Vérifier le mesurage annexé à l’acte."), n("rooms","Chambres",evidence,0,20,"1"),
    t("condition","État et prestations",evidence), t("parking","Stationnement",evidence), t("familyContext","Aide familiale déclarée",evidence), t("currentCharges","Charges historiques déclarées",evidence), t("operations","Historique d’exploitation",evidence),
    t("occupancy","Dernière occupation personnelle",evidence), t("management","Gestion à distance",evidence),
    t("oldConcierge","Conciergerie précédente",evidence),t("fungus","Antécédent de mérule",evidence),n("initialListing","Prix envisagé initialement (€)",evidence),
    n("otherAcquisition","Autre prix d’achat évoqué (€)",evidence), n("price","Prix cible (€)","Base de simulation, à rapprocher des ventes DVF.",200000,350000)]},
  {title:"Acquisition",note:"L’acte fixe le prix fiscal et les anniversaires. Les flux d’acquisition servent au TRI historique.",fields:[
    d("acquired","Date de signature","Saisir la date exacte de l’acte. Une date estimée décale les anniversaires."),
    n("purchase","Prix d’achat à l’acte (€)","Vérifier l’acte définitif. Sert au calcul de plus-value."),
    n("actualAcq","Frais d’acquisition admissibles (€)","Total réel validé par le notaire, honoraires admissibles inclus une seule fois."),
    ...amountList([["notary","Frais notariés payés (€)"],["buyAgency","Commission d’achat (€)"],["initialEquity","Apport personnel initial (€)"],
      ["bridge","Travaux financés par le prêt (€)"],["bankFee","Dossier bancaire (€)"],["guarantee","Garantie bancaire (€)"],["furniture","Mobilier initial (€)"],
      ["laterWorks","Rénovations ultérieures (€)"],["initialAid","Aides et subventions (€)"],["otherDebt","Autres prêts liés au bien (€)"],["acqFamily","Apport familial initial (€)"]],evidence)]},
  {title:"Crédit bancaire",note:"Sans échéancier contractuel, les soldes futurs sont des estimations et la mensualité hors assurance reste à confirmer.",fields:[
    t("loanType","Type de prêt",evidence), d("loanStart","Obtention du prêt",evidence),n("initialLoan","Montant initial (€)",evidence),
    d("loanAsOf","Date du capital restant dû",evidence),n("debt","Capital restant dû (€)",evidence),p("interest","Taux nominal annuel (%)",evidence,30),
    n("payment","Mensualité constatée (€)",evidence),yn("insuranceIncluded","Assurance incluse dans la mensualité ?","Vérifier le relevé pour éviter un double comptage."),
    n("insurance","Assurance emprunteur mensuelle (€)","Distinguer prime et remboursement du prêt."),
    n("remaining","Échéances restantes",evidence,0,600,"1"),d("nextPayment","Prochaine échéance",evidence),d("loanEnd","Fin prévisionnelle",evidence),
    n("repaid","Capital déjà remboursé (€)",evidence),p("repaidPct","Capital déjà remboursé (%)",evidence),n("annuity","Annuité constatée (€)",evidence)]},
];

export const sale: Section[] = [
  {title:"Prix et acte de vente",note:"Le net vendeur est calculé une seule fois. Le prix d’acte et la charge d’honoraires sont affichés séparément.",fields:[
    n("price","Prix de vente (€)","Fourchette de simulation demandée.",200000,350000),
    s("priceFormat","Type de prix","Le prix net vendeur exclut les honoraires.","Net vendeur","FAI"),
    s("channel","Canal","Pour documenter les conditions de mandat.","Particulier","Agence traditionnelle","Mandataire","Commission fixe","Commission variable"),
    p("commission","Honoraires TTC (%)","Vendeur : base FAI. Acquéreur : base net vendeur.",8),n("fixedFee","Honoraires fixes (€)","Prioritaires en mode commission fixe."),
    s("payer","Charge des honoraires","Voir le mandat et le projet d’acte.","Vendeur","Acquéreur"),
    d("saleDate","Date de vente simulée","Date de signature de l’acte authentique."),
    p("ownership","Quote-part vendue (%)","La fiscalité est simulée pour une seule personne. Montants de dette et frais de trésorerie à sa charge."),
    n("saleDeduct","Autres frais déductibles validés (€)","Sous-ensemble des dépenses de sortie, hors honoraires déjà traités. Validation notaire."),
  ]},
  {title:"Frais de sortie et famille",note:"Dans ces postes de trésorerie, saisir explicitement 0 si un poste est écarté.",fields:[
    ...amountList([["diagnostics","Diagnostics et DPE (€)"],["meruleDiag","Diagnostic mérule (€)"],["syndic","Syndic et état daté (€)"],["release","Mainlevée (€)"],
      ["ira","Indemnité bancaire réelle (€)"],["accrued","Intérêts courus (€)"],["representative","Représentant fiscal (€)"],
      ["arrears","Dettes et charges à solder (€)"],["foreignTax","Fiscalité étrangère résiduelle (€)"],["otherSale","Autres frais (€)"],
      ["familyDue","Dette familiale exigible (€)"],["familyGiftBack","Somme volontairement reversée (€)"]],estimate),
    n("propertyProrata","Prorata de taxe foncière à charge (€)","Signe négatif si crédit au vendeur selon l’accord.",-1e6,1e6),
  ]},
];

export const tax: Section[] = [
  {title:"Résidence fiscale et exonérations",note:"Le foyer, l’activité, les intérêts économiques et la convention déterminent le domicile fiscal. Les réponses n’établissent pas à elles seules un droit.",fields:[
    t("nationality","Nationalité",evidence), t("country","Résidence fiscale effective","Confirmer juridiquement avant la cession."),
    t("mobility","Contexte de mobilité",evidence),t("treaty","Convention fiscale et double imposition","Demander une lecture France / État de résidence."),
    t("taxDispute","Taxe d’habitation 2024–2025",evidence),
    yn("nonresident","Non-résidence en France validée ?","Sur avis professionnel et justificatifs, pas sur le seul nombre de jours passés à l’étranger."),
    d("departure","Transfert du domicile fiscal","Le délai court jusqu’au 31 décembre de la dixième année suivante."),
    yn("nationalEligible","Nationalité UE/EEE admissible ?","Conventions et clauses particulières à valider au besoin."),
    yn("twoYears","Deux années continues de résidence fiscale française ?","Vérifier avis d’impôt et historique avant cession."),
    yn("proofTax","Justificatifs de résidence disponibles ?","À présenter au notaire sans les importer dans cette application."),
    yn("direct","Détention directe ?","L’article 150 U II 2° vise le cédant personne physique."),
    yn("prior","Exonération non-résident déjà utilisée ?","L’exonération de 150 000 € est limitée à une résidence par contribuable."),
    yn("formerMain","Résidence principale à la date du départ ?","Condition de l’exonération ancienne résidence principale."),
    yn("departureTreaty","État de transfert admissible au 244 bis A ?","État UE ou assistance administrative et recouvrement, sous conditions."),
    yn("noThirdParty","Aucune mise à disposition depuis le départ ?","Y compris location saisonnière ou prêt à titre gratuit."),
    d("freeSince","Libre disposition continue depuis","Au-delà des dix ans, sans location ni mise à disposition depuis le 1er janvier de l’année précédente."),
    yn("socialEligible","Taux de solidarité 7,5 % validé ?","Vérifier affiliation et absence de charge d’un régime obligatoire français."),
    t("affiliation","Régime de sécurité sociale",evidence),t("representativeRule","Dispense ou représentant à prévoir","Vérifier la juridiction et les dispenses propres au prix, à la détention et à l’ancienne résidence principale."),
    s("exemption","Exonération appliquée à la comparaison","Sélectionner une option validée. Les scénarios conditionnels restent visibles.","Aucune","Non-résident","Résidence principale","Ancienne résidence principale","Premier remploi"),
    yn("exemptionConfirmed","Exonération validée pour le calendrier simulé ?","Contrôle notaire incluant délais, non-cumul, occupation et preuves."),
    p("reinvestFraction","Quote-part de remploi admissible (%)","Remploi sous 24 mois. Vérifier notamment l’absence de propriété de la résidence principale durant les quatre années précédentes."),
  ]},
  {title:"LMNP et LMP",note:"Renseigner le montant fiscal confirmé. Les amortissements reportés et les dépenses déjà prises en compte sont à rapprocher du tableau comptable.",fields:[
    s("regime","Régime à la cession","La plus-value professionnelle suit un moteur distinct.","Particulier","LMNP réel","LMNP micro","LMP"),
    n("amort","Montant net réintégrable validé (€)","Amortissements effectivement admis selon l’article 39 C. Faire confirmer la ventilation, les exclusions et le traitement des travaux."),
    n("amortActualWorksException","Part à exclure avec travaux réels (€)","Ajustement validé par le notaire pour les méthodes A/C, si le montant net saisi correspond à la méthode forfaitaire."),
    n("amortAssumption","Hypothèse centrale de réintégration (€)","Utilisée uniquement pour une simulation lorsque le montant validé manque."),
    ...amountList([["land","Valeur comptable du terrain (€)"],["building","Valeur comptable du bâtiment (€)"],["booked","Amortissements comptabilisés (€)"],
      ["deducted","Amortissements fiscalement admis (€)"],["deferred","Amortissements reportés (€)"],["furnAmort","Amortissements du mobilier (€)"],
      ["workAmort","Amortissements des travaux (€)"],["losses","Déficits reportables (€)"],["householdRent","Recettes meublées du foyer (€)"],
      ["jobIncome","Revenus professionnels du foyer (€)"],["bookValue","Valeur nette comptable LMP (€)"],["proCost","Prix de revient professionnel (€)"],
      ["averageLmp","Moyenne des recettes 151 septies (€)"],["proYears","Années complètes d’affectation professionnelle"],
      ["activityYears","Années d’exercice professionnel 151 septies"]],evidence),
    d("cessation","Date de cessation éventuelle","Demander au comptable le traitement du passage en location nue."),
    yn("art151","Champ et conditions du 151 septies validés ?","Si oui, calcul avec seuils prestations de service 90 000 € / 126 000 €, sous réserve du cas."),
    p("shortRate","Taux IR court terme LMP (%)",estimate),p("longRate","Taux global long terme LMP (%)",estimate),p("shortSocial","Cotisations court terme LMP (%)",estimate),
    n("extraTax","Autres contributions françaises (€)","Montant confirmé ou estimé par un fiscaliste, hors IR, prélèvements et surtaxe calculés."),
  ]},
];

const rentFields = (prefix: string) => [
  p(prefix+"Vac","Vacance (%)",annual),p(prefix+"Unpaid","Impayés (%)",annual),p(prefix+"Manage","Gestion (%)","Sur loyers encaissés."),
  ...amountList([["GLI","Assurance loyers impayés (€)"],["Entry","Mise en location / état des lieux annualisés (€)"],["PNO","Assurance PNO (€)"],
    ["Copro","Copropriété non récupérable (€)"],["CoproRec","Copropriété récupérable (€)"],["Taxe","Taxe foncière (€)"],["Teom","TEOM récupérable (€)"],
    ["Other","Entretien et autres charges (€)"],["Capex","Travaux exceptionnels annualisés (€)"],["Fixed","Charges supplémentaires (€)"],
    ["Tax","IR et prélèvements/cotisations annuels (€)"],["Deductions","Charges fiscales déductibles, hors intérêts (€)"],["Loss","Déficits imputables validés (€)"],
    ["CFE","CFE (€)"],["Accounting","Comptabilité (€)"],["Furniture","Provision mobilier (€)"],["NewAmort","Réintégration annuelle future estimée (€)"]]
     .map(([id,label])=>[prefix+id,label] as [string,string]),annual),
  p(prefix+"IR","Taux marginal IR (%)","Hypothèse de taux marginal, non adaptée automatiquement au taux minimum non-résident."),
  p(prefix+"Social","Taux social locatif (%)","Utiliser un montant d’impôt et cotisations annuel saisi si cas professionnel ou international."),
  s(prefix+"Fiscal","Régime locatif","Choisir ou saisir un impôt annuel validé.","Micro-foncier","Réel foncier","Micro-BIC meublé","Micro-BIC tourisme classé","Micro-BIC tourisme non classé","Réel BIC","Saisie manuelle"),
  yn(prefix+"Eligible","Éligibilité au régime vérifiée ?","Vérifier recettes du foyer, option exercée, réglementation et année fiscale."),
  n(prefix+"DedAmort","Amortissements locatifs admis par an (€)","Au réel BIC seulement, limités au bénéfice avant amortissements."),
  n(prefix+"FoncierBenefit","Économie IR de déficit foncier validée (€)","Saisir l’économie annuelle applicable, selon imputation et reports."),
];
export const rentals: Section[] = [
  ...(["bare","furnished","air"] as const).map((prefix,i): Section=>({
    title:["Location nue","Meublé longue durée","Location touristique"][i],
    note:i===2?"Les nuits et séjours sont calculés selon l’occupation saisie. Aucune saisonnalité de marché n’est présumée.":"Les loyers projetés sont des hypothèses à documenter au moyen de comparables.",
    fields:[
      ...(i===2 ? [
        n("airTurnover","CA annuel alternatif (€)","Optionnel si prix à la nuit et occupation sur les 12 mois sont renseignés."),
        n("airNight","Prix par nuit (€)",estimate),n("airStay","Durée de séjour (nuits)",estimate,1,365),
        p("airPlatform","Frais plateformes (%)","Calculés sur recettes brutes."),n("airCleaning","Ménage et blanchisserie par séjour (€)",estimate),
        n("airCosts","Énergie et consommables annuels (€)",annual),n("airStayTax","Taxe de séjour supportée (€)",annual),
        n("airHours","Heures de gestion par mois",estimate,0,744),n("airHourValue","Valeur d’une heure (€)",estimate),
        t("airCompliance","Enregistrement, usage, classement, copropriété et DPE","Valider avec la Ville, le syndic et les diagnostics."),
        t("airSemi","Organisation semi-automatisée","Décrire l’intervention des prestataires locaux et tester le taux de conciergerie."),
        ...Array.from({length:12},(_,month)=>p("airMonth"+month,new Intl.DateTimeFormat("fr",{month:"long",timeZone:"UTC"}).format(new Date(Date.UTC(2027,month,1)))+" · occupation (%)",estimate)),
      ] : [n(prefix+"Monthly","Loyer mensuel hors charges (€)","Fourchette de simulation demandée, à rapprocher de références locatives.",600,1600),
        t(prefix+"Lease","Bail, DPE et délai de récupération","Vérifier décence, congé, bail étudiant ou conditions du bail mobilité."),
        p(prefix+"OccupiedDiscount","Décote en revente occupée (%)",estimate)]),
      ...rentFields(prefix),
    ],
  })),
  {title:"Historique Airbnb déclaré",note:"Les chiffres de septembre 2026 sont provisoires. L’écart conciergerie est calculé dans l’historique.",fields:[
    n("airLow","CA annuel habituel bas (€)",evidence),n("airHigh","CA annuel habituel haut (€)",evidence),
    n("airSepGross","Septembre · CA brut cumulé (€)",evidence),n("airSepNet","Après plateformes et taxe de séjour (€)",evidence),
    n("airSepFinal","Montant net annoncé (€)",evidence),p("airOldManage","Conciergerie historique (%)",evidence),
  ]},
];
export const projection: Section[] = [
  {title:"Conservation et vente différée",note:"Les projections supposent des règles constantes, sous réserve de toute évolution législative.",fields:[
    n("growth","Évolution annuelle du bien (%)",estimate,-5,5), n("index","Indexation annuelle des loyers (%)","Borner selon IRL et conditions du bail.",-5,10),
    n("chargeGrowth","Hausse annuelle des charges (%)",estimate,-5,20),n("discount","Taux d’actualisation (%)",estimate,-10,50),
    n("delayYears","Horizon de vente différée (années)","La stratégie de vente différée vend à cet horizon, puis réinvestit le solde.",1,5,"1"),
    n("unexpected","Travaux imprévus à court terme (€)",estimate),s("holdMode","Exploitation avant vente différée","Les loyers et les frais proviennent du module Locations.","Nue","Meublée","Airbnb"),
    p("rangeRent","Écart pessimiste / optimiste sur recettes (%)",estimate),p("rangeExpense","Écart pessimiste / optimiste sur coûts (%)",estimate),
    n("rangeGrowth","Écart sur évolution annuelle (points)",estimate,0,10),
  ]},
  {title:"Réinvestissement",note:"Les taux sont des hypothèses de capitalisation. Les supports et la disponibilité font l’objet d’une comparaison.",fields:[
    n("return1","Scénario A · rendement annuel net (%)",estimate,-50,50),n("return2","Scénario B · rendement annuel net (%)",estimate,-50,50),
    n("return3","Scénario C · rendement annuel net (%)",estimate,-50,50),n("return4","Scénario D · rendement annuel net (%)",estimate,-50,50),
    n("inflation","Inflation annuelle (%)",estimate,-5,30),n("reserve","Réserve de sécurité (€)",estimate),
    p("investShare","Part du solde à investir (%)",estimate),p("entryCosts","Frais d’entrée (%)",estimate),
    p("withdraw","Taux annuel de retrait indicatif (%)",estimate),n("reserveRate","Rendement annuel de la part non investie (%)",estimate,-10,30),
  ]},
];
export const personal: Section[] = [
  {title:"Objectifs et contraintes",note:"Les objectifs déclarés sont préremplis. Les contraintes chiffrées aident à calculer les seuils de décision.",fields:[
    t("purpose","Objectif personnel",evidence),n("professionalGoal","Objectif mensuel professionnel (€)",evidence),
    n("cashNeed","Liquidités nécessaires à court terme (€)",estimate),n("minCapital","Capital minimal après vente (€)",estimate),
    t("goal5","Objectif patrimonial à 5 ans",evidence),t("goal10","Objectif patrimonial à 10 ans",evidence),n("minIncome","Revenu mensuel recherché (€)",estimate),
    n("maxNegative","Cash-flow mensuel négatif toléré (€)",estimate),n("maxWorks","Travaux imprévus tolérés (€)",estimate),n("maxHours","Gestion maximale (heures/mois)",estimate,0,744),
    n("freedom","Importance de la liberté géographique / 10",evidence,0,10),n("attachment","Attachement au bien / 10",evidence,0,10),
    n("newDamage","Capacité à gérer un sinistre / 10",evidence,0,10),n("riskTolerance","Tolérance au risque financier / 10",evidence,0,10),
    t("assetPref","Préférence liquidités / immobilier",evidence),t("proProject","Projet professionnel et capital nécessaire",evidence),
  ]},
  {title:"Pondération de la stratégie",note:"Les poids sont normalisés selon leur somme. Les notes subjectives sont saisies pour chaque stratégie.",fields:[
    ...["Performance nette","Liquidité","Maîtrise des risques","Liberté géographique","Simplicité","Charge mentale"].map((label,i)=>p("weight"+i,label+" · poids (%)",estimate)),
  ]},
];

export const yearsFields = [
  ...amountList([["airbnb","Airbnb brut"],["others","Booking et autres plateformes"],["directIncome","Locations directes"],["refund","Indemnités et remboursements"]],annual),
  ...amountList([["platform","Plateformes"],["conciergerie","Conciergerie"],["clean","Ménage et blanchisserie"],["staytax","Taxe de séjour supportée"],["utilities","Eau et énergie"],
    ["internet","Internet"],["pno","Assurance PNO"],["insurance","Assurance emprunteur"],["taxe","Taxe foncière"],["housing","Taxe d’habitation"],
    ["cfe","CFE"],["accountant","Comptabilité"],["fees","Frais bancaires"],["condo","Copropriété"],["work","Travaux"],["furn","Mobilier"],["incomeTax","Impôt locatif"],
    ["social","Cotisations sociales"],["payments","Échéances hors assurance"],["principal","Capital remboursé"],["interest","Intérêts"],
    ["personalFunds","Apports personnels"],["familyFunds","Apports familiaux"]],annual),
  s("annualRegime","Régime annuel",evidence,"LMNP réel","LMNP micro","LMP","Location nue","Sans activité"),
];
export const workFields = [
  d("date","Date",evidence),t("description","Description",evidence),t("business","Entreprise",evidence),
  s("category","Catégorie",evidence,"Mérule et fongicide","Humidité","Structure / reconstruction","Isolation","Électricité","Plomberie","Salle de bain","Cuisine",
    "Menuiseries","Chauffage","Agrandissement","Peinture","Entretien","Mobilier","Copropriété","Autre"),
  n("ttc","Montant TTC (€)",evidence),n("ht","Montant HT (€)",evidence),t("payer","Payeur",evidence),yn("bill","Facture disponible ?",evidence),yn("receipt","Paiement justifié ?",evidence),
  n("refund","Indemnisation (€)",evidence),yn("deducted","Déjà déduit fiscalement ?",evidence),yn("capitalized","Immobilisé ou amorti ?",evidence),
  n("amort","Amortissements admis (€)",evidence),yn("eligible","Éligibilité potentielle ?",evidence),
  yn("validated","Validation notaire obtenue ?","Le moteur n’utilise que le montant admissible confirmé."),
  n("allowed","Montant net admissible validé (€)","Net des exclusions et des montants déjà pris en compte. Le comptable doit contrôler la cohérence avec la réintégration LMNP."),
];
export const familyFields = [
  d("date","Date",evidence),s("type","Nature",evidence,"Don","Prêt","Avance","Remboursement","Restitution volontaire"),
  s("use","Emploi",evidence,"Travaux","Mensualités","Fonctionnement","Acquisition","Autre"),
  t("detail","Description / référence de pièce","Identifier les doublons avec les déclarations historiques."),n("amount","Montant (€)",evidence),
  n("due","Part actuellement exigible (€)","Inclure uniquement les sommes effectivement dues, nettes des remboursements déjà enregistrés."),
];
export const loanFields = [
  d("date","Date d’échéance","L’échéancier importé doit contenir les dates ISO AAAA-MM-JJ."),
  n("balance","Capital restant dû après échéance (€)",evidence),n("principal","Capital de l’échéance (€)",evidence),
  n("interest","Intérêts de l’échéance (€)",evidence),n("insurance","Assurance de l’échéance (€)",evidence),
];
export const marketFields = [
  s("type","Type",evidence,"Vente signée","Annonce de vente","Loyer signé","Annonce locative","Estimation d’agence"),
  d("date","Date de la référence",evidence),t("source","Source ou lien vérifiable","Ex. relevé DVF, annonce archivée ou avis d’agence."),
  t("location","Rue / secteur",evidence),n("amount","Prix ou loyer mensuel HC (€)",evidence),n("area","Surface (m²)",evidence,1),
  t("features","Chambres, étage, état, DPE, risques",evidence),yn("include","Inclure dans la statistique brute ?","Sélectionner des appartements comparables et éliminer les doublons."),
];
export const agencyFields = [
  t("name","Agence",evidence),n("estimate","Estimation (€)",evidence),n("commission","Commission TTC (€)",evidence),
  n("fai","Prix FAI (€)",evidence),n("net","Prix net vendeur (€)",evidence),yn("exclusive","Exclusivité",evidence),
  t("duration","Durée du mandat",evidence),t("services","Prestations",evidence),t("delay","Délai estimé",evidence),
];
export const riskLabels = ["Mérule","Humidité","Structure","Toiture","Façade","Copropriété","Travaux votés / futurs","Fonds travaux","PV d’AG","Plan pluriannuel",
  "Impayés","Procédures","DPE","Rénovation énergétique","Inondations","Contraintes architecturales","Restrictions touristiques","Baisse du marché","Gestion à distance"];
export const riskFields = [
  s("chance","Probabilité qualitative","À apprécier d’après les justificatifs.","Faible","Moyenne","Élevée"),
  s("severity","Gravité qualitative",evidence,"Faible","Moyenne","Élevée"), n("cost","Coût potentiel (€)",estimate),
  t("evidence","Pièces, garanties, rapports ou action",evidence),
];
export const supportNames = ["Liquidités et fonds monétaires","ETF diversifiés","Obligations","Projet immobilier","Investissement professionnel"];
export const supportFields = [
  p("allocated","Allocation (%)",estimate),n("gross","Rendement brut annuel (%)",estimate,-50,50),
  p("fee","Frais annuels (%)",estimate),p("tax","Frottement fiscal annuel (points)",estimate),p("volatility","Volatilité estimée (%)",estimate),
  p("loss","Perte simulée en stress (%)",estimate),t("liquidity","Liquidité / délai de retrait",evidence),
];
export const strategicNames = ["Vente immédiate","Vente et réinvestissement","Vente différée","Location nue","Meublé longue durée","Airbnb optimisé"];
export const pointsFields = ["Liquidité","Maîtrise des risques","Liberté géographique","Simplicité","Charge mentale"].map((label,i)=>
  n("score"+i,label+" / 10","Saisir une note haute pour un profil favorable. Pour la charge mentale, 10 indique une charge faible.",0,10));
export const flowFields = [
  d("date","Date du flux",evidence),n("personal","Flux personnel (€)","Signe négatif pour une injection, positif pour un encaissement.",-1e8,1e8),
  n("family","Flux familial global (€)","Additionner les flux externes du foyer familial. Écarter les transferts internes.",-1e8,1e8),t("note","Justification",evidence),
];
export const docList = [
  ["banque","Tableau d’amortissement bancaire","Banque","Merci de transmettre l’échéancier actualisé ventilant capital, intérêts et assurance, et un décompte de remboursement anticipé indiquant indemnités et garanties."],
  ["acte","Acte authentique d’acquisition","Notaire","Merci de confirmer la date, le prix, la quote-part, les frais admissibles ainsi que le prochain anniversaire fiscal."],
  ["amortissements","Tableau des amortissements LMNP","Comptable","Merci de distinguer les amortissements comptabilisés, admis et reportés par actif, d’identifier les exclusions et de confirmer le traitement des travaux."],
  ["residence","Justificatifs de résidence fiscale","Notaire","Merci d’examiner le domicile fiscal, la date de transfert, le plafond de l’article 150 U et les règles de prélèvements sociaux et de représentation."],
  ["travaux","Factures de travaux et traitement de la mérule","Notaire","Merci de confirmer les dépenses admissibles, les justificatifs et la méthode de majoration la plus adaptée."],
  ["bilans","Bilans et déclarations depuis 2020","Comptable","Merci de transmettre les résultats et régimes annuels, ainsi que les recettes et les amortissements admis ventilés."],
  ["copro","Appels de fonds et PV d’assemblées","Syndic","Merci de transmettre les appels de fonds, PV récents, travaux votés et à venir, et le plan pluriannuel disponible."],
  ["dpe","DPE et diagnostics","Syndic ou diagnostiqueur","Merci de confirmer la classe énergétique et les diagnostics requis à la vente et à la mise en location."],
  ["marche","Estimations et comparables vérifiables","Agences","Merci d’indiquer les références signées, prix FAI et net vendeur, honoraires TTC, type de mandat, prestations et délai estimé."],
] as const;

export const tableFields = {history:yearsFields, works:workFields, family:familyFields, loan:loanFields, market:marketFields,
  agency:agencyFields, risks:riskFields, supports:supportFields, scores:pointsFields, flows:flowFields};
export const sections = [...property,...sale,...tax,...rentals,...projection,...personal];
export const documentFields = docList.map(([id,label])=>yn("doc_"+id,label,"Marquer comme obtenu après lecture du document."));
export const auditSchema = z.object({
  data:dataSchema,
  tables:z.object({
    history:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    works:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    family:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    loan:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    market:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    agency:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    risks:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    supports:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    scores:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
    flows:z.array(z.object({id:z.string().max(80),cells:dataSchema})),
  }),
});
export type Audit = z.infer<typeof auditSchema>;
export type Table = keyof Audit["tables"];
export function blankAudit(): Audit {
  return {data:{}, tables:{
    history:Array.from({length:7},(_,index)=>({id:String(2020+index),cells:{}})),
    works:[],family:[],loan:[],market:[],agency:[],flows:[],
    risks:riskLabels.map(id=>({id,cells:{}})),supports:supportNames.map(id=>({id,cells:{}})),
    scores:strategicNames.map(id=>({id,cells:{}})),
  }};
}
export function isDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
}
export function fieldError(field: Field, value: unknown) {
  if (value===null || value===undefined || value==="") return "";
  if (field.kind==="number" && (typeof value!=="number" || !Number.isFinite(value) || value<(field.min??-Infinity) ||
    value>(field.max??Infinity) || (field.step==="1" && !Number.isInteger(value)))) return "Valeur hors des limites autorisées.";
  if (field.kind==="date" && (typeof value!=="string" || !isDate(value))) return "Date invalide.";
  if (field.kind==="select" && (typeof value!=="string" || !field.options?.includes(value))) return "Option invalide.";
  if (field.kind==="text" && (typeof value!=="string" || value.length>3000)) return "Texte trop long ou invalide.";
  return "";
}
export function validAudit(audit: Audit) {
  const mappings: [Data,Field[]][] = [[audit.data,[...sections.flatMap(section=>section.fields),...documentFields]]];
  for (const key of Object.keys(tableFields) as Table[]) {
    const rows=audit.tables[key];
    if (new Set(rows.map(row=>row.id)).size!==rows.length) return false;
    if (key==="history" && rows.some(row=>!/^20\d{2}$/.test(row.id))) return false;
    mappings.push(...rows.map(row=>[row.cells,tableFields[key]] as [Data,Field[]]));
  }
  return mappings.every(([data,fields])=>Object.entries(data).every(([id,entry])=>{
    const field=fields.find(item=>item.id===id);
    return field && !fieldError(field,entry.value);
  }));
}
