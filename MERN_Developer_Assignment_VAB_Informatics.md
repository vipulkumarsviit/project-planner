**MERN Fullstack Developer**

Technical Assessment

*AI-Powered Task Decomposition Engine*

# **Overview**

Build a **Task Decomposition API** that takes a complex project description and breaks it down into atomic, actionable tasks with dependencies, time estimates, and priority scores. The twist: your system must handle **ambiguous, contradictory, and incomplete requirements**—exactly what real-world projects look like.

# **The Challenge**

You're building the backend logic for a project planning tool. The system receives messy, human-written project descriptions and must output structured, executable task lists.

## **Core Requirements**

### **1\. POST /api/decompose**

Accepts a project description and returns a structured task breakdown.

**Input Example:**

{

  "description": "Build an e-commerce site with user auth, product  
   catalog, shopping cart, and payments. Mobile-first but needs to  
   work on desktop. Launch in 2 weeks. Budget is tight so keep it  
   simple, but the CEO wants it to look premium.",  
  "constraints": { "maxTasks": 20, "teamSize": 2, "hoursPerDay": 6 }  
}

**Expected Output Structure:**

{  
  "tasks": \[{  
    "id": "task-1", "title": "Set up project structure",  
    "description": "Initialize MERN stack with folder structure",  
    "estimatedHours": 2, "priority": 1, "dependencies": \[\],  
    "category": "setup", "ambiguityFlags": \[\]  
  }\],  
  "conflicts": \[{  
    "type": "contradiction",  
    "description": "'Keep it simple' conflicts with 'look premium'",  
    "suggestion": "Focus on clean UI with good typography"  
  }\],  
  "feasibilityScore": 0.65,  
  "warnings": \["Timeline is aggressive for scope"\]  
}

### **2\. POST /api/validate**

Takes a task list and validates logical consistency:

* Circular dependency detection  
* Timeline feasibility given constraints  
* Resource conflict identification

### **3\. POST /api/clarify**

Given a project description, return a list of clarifying questions that would resolve ambiguities.

# **The Tricky Parts (This Is Where We Evaluate You)**

## **Logic Challenge 1: Dependency Graph Resolution**

Tasks have dependencies. Your system must:

* Detect circular dependencies and break them intelligently  
* Calculate critical path  
* Identify parallelizable tasks  
* Handle implicit dependencies (e.g., "payments" implicitly depends on "user auth")

## **Logic Challenge 2: Contradiction Detection**

Real requirements contradict. Detect and flag:

* "Fast delivery" \+ "High quality" \+ "Low budget" (pick two)  
* "Simple" \+ "Premium"  
* "Mobile-first" \+ features that don't translate well to mobile

## **Logic Challenge 3: Ambiguity Scoring**

Rate each requirement's clarity (0-1) and flag what needs clarification:

* "Should work well" → ambiguous (0.2)  
* "Load time under 3 seconds" → clear (0.9)

## **Logic Challenge 4: Feasibility Calculator**

Given team size, hours per day, task estimates, and dependencies—calculate whether the project is feasible and by what margin.

# **Technical Requirements**

* Node.js/Express backend  
* MongoDB for storing decomposition templates and patterns  
* React frontend with a simple interface to input descriptions and view results  
* **No AI API calls allowed in production code**—you must implement the logic yourself (rule-based, heuristics, pattern matching)

# **Evaluation Criteria**

| Criteria | Weight |
| :---- | :---: |
| Dependency graph logic correctness | **25%** |
| Contradiction/ambiguity detection accuracy | **25%** |
| Code organization and clarity | **20%** |
| Edge case handling | **15%** |
| API design and error handling | **10%** |
| UI functionality (basic is fine) | **5%** |

# **Submission Requirements**

1. GitHub repo with clear README  
2. Working deployed version (Render, Railway, Vercel—your choice)  
3. A **APPROACH.md** file explaining:

   * How you approached the logic problems  
   * What prompts you used with AI assistants (if any) and why  
   * Trade-offs you made  
   * What you'd improve with more time

# **Test Cases to Handle**

**Test 1: Circular Dependency**

{ "description": "Feature A needs Feature B. Feature B needs  
  Feature C. Feature C needs Feature A." }  
*Expected: Detect cycle, suggest resolution*

**Test 2: Impossible Timeline**

{ "description": "Build Netflix clone",  
  "constraints": { "maxTasks": 10, "teamSize": 1,  
    "hoursPerDay": 4, "deadline": "3 days" } }  
*Expected: feasibilityScore \< 0.3, clear warnings*

**Test 3: Vague Requirements**

{ "description": "Make it pop. Users should love it.  
  Needs to be fast." }  
*Expected: High ambiguity flags, clarifying questions generated*

**Test 4: Hidden Dependencies**

{ "description": "Add payment processing and order history" }  
*Expected: System infers need for user auth, database, order model*

# **Time Limit**

**8 hours** from when you receive this assignment.

# **What We're Really Testing**

4. **Can you break down ambiguous problems?** The spec is intentionally underspecified.  
5. **Do you understand graph algorithms?** Dependency resolution requires them.  
6. **Can you use AI tools effectively?** We want to see your APPROACH.md—how you prompted, what you accepted vs. modified, where you recognized AI limitations.  
7. **Do you handle edge cases?** The test cases hint at gotchas.  
8. **Can you ship?** A working deployed version matters more than perfect code.

***Good luck. Show us how you think.***
