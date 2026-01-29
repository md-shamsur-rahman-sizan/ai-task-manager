import os
import logging
from typing import Optional
from contextlib import asynccontextmanager

import google.generativeai as genai
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from supabase import create_client, Client
from dotenv import load_dotenv

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

# Initialize AI and Database
genai.configure(api_key=os.environ.get("GOOGLE_API_KEY"))
ai_model = genai.GenerativeModel("gemini-1.5-flash")

supabase_url: str = os.environ.get("SUPABASE_URL", "")
supabase_key: str = os.environ.get("SUPABASE_KEY", "")

if not supabase_url or not supabase_key:
    raise ValueError("Missing SUPABASE_URL or SUPABASE_KEY environment variables")

supabase: Client = create_client(supabase_url, supabase_key)

# Pydantic Models
class TaskCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=500)

class TaskResponse(BaseModel):
    id: int
    title: str
    ai_tip: str
    is_completed: bool
    created_at: Optional[str] = None

# Constants
DEFAULT_AI_TIP = "Stay focused and take it one step at a time."
AI_PROMPT_TEMPLATE = "Give a short, 5-8 word productivity tip for: {title}"
MAX_RETRIES = 2

async def generate_ai_tip(task_title: str) -> str:
    """Generate AI-powered productivity tip for a task."""
    try:
        prompt = AI_PROMPT_TEMPLATE.format(title=task_title)
        ai_response = ai_model.generate_content(prompt)
        tip = ai_response.text.strip()
        
        if not tip:
            return DEFAULT_AI_TIP
            
        return tip
    except Exception as e:
        logger.error(f"AI generation error: {e}")
        return DEFAULT_AI_TIP

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown events."""
    logger.info("Application startup")
    yield
    logger.info("Application shutdown")

app = FastAPI(
    title="AI Task Manager API",
    description="A task management API with AI-powered insights",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS Configuration
allowed_origins = os.environ.get("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)

@app.get("/tasks", response_model=list[TaskResponse])
async def get_tasks(limit: int = Query(100, ge=1, le=500)):
    """Retrieve all tasks ordered by creation date."""
    try:
        response = supabase.table("tasks").select("*").order("created_at", desc=True).limit(limit).execute()
        return response.data
    except Exception as e:
        logger.error(f"Error fetching tasks: {e}")
        raise HTTPException(status_code=500, detail="Failed to fetch tasks")

@app.post("/tasks", response_model=TaskResponse, status_code=201)
async def create_task(task: TaskCreate):
    """Create a new task with AI-generated productivity tip."""
    try:
        # Generate AI tip
        ai_tip = await generate_ai_tip(task.title)
        
        # Insert into database
        new_task = {
            "title": task.title,
            "ai_tip": ai_tip,
            "is_completed": False,
        }
        
        response = supabase.table("tasks").insert(new_task).execute()
        
        if not response.data:
            raise HTTPException(status_code=500, detail="Failed to create task")
        
        return response.data[0]
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating task: {e}")
        raise HTTPException(status_code=500, detail="Failed to create task")

@app.delete("/tasks/{task_id}", status_code=204)
async def delete_task(task_id: int):
    """Delete a task by ID."""
    try:
        # Verify task exists
        existing = supabase.table("tasks").select("id").eq("id", task_id).execute()
        if not existing.data:
            raise HTTPException(status_code=404, detail="Task not found")
        
        # Delete task
        supabase.table("tasks").delete().eq("id", task_id).execute()
        return None
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error deleting task {task_id}: {e}")
        raise HTTPException(status_code=500, detail="Failed to delete task")

@app.get("/health")
async def health_check():
    """Health check endpoint."""
    return {"status": "healthy"}