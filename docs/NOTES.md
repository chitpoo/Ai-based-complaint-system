# Notes

- The backend is a Spring Boot 3.4 REST API on Java 17, under backend/.
- The ML service is a FastAPI app in ml-service/ that exposes /predict and /health.
- The frontend is a React 18 app built with Vite, under frontend/.
- MySQL 8 is the database; create Grievance_System with utf8mb4 before the first backend start.
- The backend creates its own tables on first start, so no manual migration is needed locally.
- Run python train.py in ml-service/ first; the service refuses to start without its model files.
- Start the ML service locally with uvicorn app:app --port 8000.
- Build the backend with mvn clean package, then run the jar from backend/target.
- The API listens on http://localhost:8080/api by default.
- The frontend dev server runs on http://localhost:5173 after npm run dev.
- Copy frontend/.env.example to frontend/.env before running the frontend.
- VITE_API_URL is the only frontend setting and points the app at the backend.
- backend/.env.example lists every backend environment variable.
- Local backend secrets go in application-local.properties, which is gitignored.
- JWT_SECRET must be at least 32 characters or the backend will not start.
- JWT_EXPIRATION_MS defaults to 86400000, a 24-hour token lifetime.
- ADMIN_EMAIL and ADMIN_PASSWORD create the first admin account on first start.
- ML_URL tells the backend where the ML service lives; it defaults to http://localhost:8000.
