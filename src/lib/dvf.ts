import "server-only";
import type { Row } from "./fields";

const source2025="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees?resource_id=b3a0c6d2-2a5a-45a3-81a8-9e860caf5e14";
const source2026="https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees?resource_id=4fa87df4-ac08-447f-8460-2daed16c2cfb";

// Extraction DGFiP / data.gouv.fr, livraison octobre 2026, Licence Ouverte 2.0.
// Une mutation, un appartement, trois pièces principales et 50 à 80 m² de surface bâtie.
const snapshot=[
  ["2025-161375","2025-03-14","Place Hamelin",80,313000,0,"Oui"],
  ["2025-161892","2025-03-28","Rue Haute",53,150000,1,"Non"],
  ["2025-165412","2025-06-18","Rue aux Chats",53,187500,2,"Non"],
  ["2025-166590","2025-07-08","Rue aux Chats",66,217364.27,2,"Non"],
  ["2025-170933","2025-09-18","Rue de la Chaussée",60,192000,0,"Oui"],
  ["2025-169892","2025-09-23","Rue du Puits",67,265000,0,"Oui"],
  ["2025-173861","2025-11-28","Rue de la République",54,112000,1,"Non"],
  ["2025-174687","2025-12-16","Rue de la Bavole",53,176500,0,"Oui"],
  ["2026-75866","2026-02-20","Rue Vannier",55,240000,1,"Non"],
  ["2026-75863","2026-03-10","Rue de la République",59,175919,1,"Non"],
] as const;

export const dvfComparables:Row[]=snapshot.map(([id,date,location,area,amount,dependencies,include])=>({
  id:"dvf-"+id,cells:{
    type:{value:"Vente signée",status:"confirmée"},
    date:{value:date,status:"confirmée"},
    location:{value:location,status:"confirmée"},
    amount:{value:amount,status:"confirmée"},
    area:{value:area,status:"confirmée"},
    source:{value:date.startsWith("2026")?source2026:source2025,status:"confirmée"},
    features:{value:"Mutation "+id+" · 3 pièces principales · "+(dependencies?dependencies+" dépendance(s) incluse(s) dans le prix. ":"")+
      "État, étage, chambres et DPE à documenter.",status:"à vérifier"},
    include:{value:include,status:"estimée"},
  },
}));
