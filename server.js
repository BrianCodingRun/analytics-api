// IMPORTS
const { app } = require("./app.js");

// Define port server
const port = process.env.PORT || 5001;

// Seul Nginx, sur la même machine, doit joindre l'API directement
const host = process.env.HOST || "127.0.0.1";

// Listen port server
app.listen(port, host, (error) => {
  if (error) throw error;
  console.log(`Server is running on port: ${port}`);
});
