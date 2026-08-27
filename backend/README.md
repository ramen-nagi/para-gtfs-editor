# FastAPI GTFS bundle service

Run locally from this directory after setting the variables in `.env`:

```bash
uvicorn app.main:app --reload
```

Deploy the `backend` directory as a Railway service using the included Dockerfile. Never expose `SUPABASE_SECRET_KEY` to the frontend.
