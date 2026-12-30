// Tient les promesses de la page de confidentialité pour les anciennes visites :
// aucune IP conservée, suppression automatique au bout de 13 mois.
// Sans « --appliquer », le script compte et ne modifie rien.
const mongoose = require("mongoose");
const { connectToDatabase } = require("../config/database.js");
const { getVisitorId } = require("../helpers/visitor.js");
const { Analytics } = require("../models/analytics.models.js");

const RETENTION_SECONDS = 396 * 24 * 60 * 60; // 13 mois

const main = async () => {
  await connectToDatabase();
  const visits = Analytics.collection;

  const withIp = await visits.find({ ip: { $exists: true } }).toArray();
  const expired = await visits.countDocuments({
    timestamp: { $lt: new Date(Date.now() - RETENTION_SECONDS * 1000) },
  });

  console.log(`Visites au total : ${await visits.countDocuments()}`);
  console.log(`Visites avec une IP ou une ville à effacer : ${withIp.length}`);
  console.log(`Visites de plus de 13 mois à supprimer : ${expired}`);

  if (!process.argv.includes("--appliquer")) {
    console.log("Rien n'a été modifié. Ajoute --appliquer pour le faire.");
    return;
  }

  if (withIp.length > 0) {
    await visits.bulkWrite(
      withIp.map(({ _id, ip, timestamp }) => ({
        updateOne: {
          filter: { _id },
          update: {
            $set: { visitorId: getVisitorId(ip, timestamp) },
            $unset: { ip: "", "location.city": "" },
          },
        },
      })),
    );
  }
  // MongoDB supprime ensuite lui-même les visites trop anciennes
  await visits.createIndex(
    { timestamp: 1 },
    { expireAfterSeconds: RETENTION_SECONDS },
  );
  console.log("Terminé : IP effacées et suppression à 13 mois activée.");
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
