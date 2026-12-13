# 🏙️ Swachh Nagar – Smart Civic Waste Management System

**Swachh Nagar** is a web-based smart civic waste management platform designed to improve urban cleanliness by connecting citizens, municipal officers, and sanitation workers through a centralized digital system.

The platform enables citizens to report garbage and sanitation-related issues, allows municipal officers to manage and assign complaints, and helps sanitation workers track and complete assigned tasks efficiently.

The main objective is to promote community participation, improve transparency, and support efficient waste management through technology.

---

## 🎯 Project Objectives

- Provide citizens with a simple platform to report cleanliness issues.
- Enable location-based complaint registration and monitoring.
- Improve coordination between citizens, municipal authorities, and sanitation workers.
- Make complaint verification, assignment, and resolution more efficient.
- Maintain transparency through complaint status tracking.
- Support data-driven monitoring of cleanliness activities.

---

## ✨ Key Features

### 👤 1. Citizen Module
- User registration and authentication.
- Submit garbage and sanitation-related complaints.
- Upload photographs as complaint evidence.
- Capture GPS location or manually enter location coordinates.
- Track complaint status and progress.
- View complaint history.

### 🏢 2. Municipal Officer Module
- Dedicated officer dashboard.
- View and manage citizen complaints.
- Verify, approve, or reject complaints.
- Assign complaints to sanitation workers.
- Monitor work progress.
- Resolve complaints after completion.
- View complaint statistics and analytics.

### 🧹 3. Sanitation Worker Module
- Dedicated worker dashboard.
- View assigned cleaning tasks.
- Access complaint details and locations.
- Update task progress.
- Mark assigned work as completed.

### 📍 4. Location-Based Monitoring
- GPS-based location capture.
- Manual latitude and longitude entry.
- Map-based complaint visualization.
- Location-based monitoring of reported cleanliness issues.

### 📊 5. Analytics and Monitoring
- Complaint statistics.
- Resolved and pending complaint monitoring.
- Dashboard-based visual reports.
- Complaint progress tracking.

### 📢 6. Cleanliness Awareness (Planned Enhancement)
- Information about cleanliness workshops.
- Updates about municipal awareness campaigns.
- Community participation and sanitation initiatives.

---

## 🔄 Complaint Management Workflow

1. **Report:** A citizen registers a complaint with a photograph and location.
2. **Verification:** The municipal officer reviews and verifies the complaint.
3. **Assignment:** The verified complaint is assigned to a sanitation worker.
4. **In Progress:** The worker starts the assigned cleaning task and updates its status.
5. **Completion:** The worker marks the task as completed.
6. **Resolution:** The officer reviews the completed task and resolves the complaint.

---

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| React.js | Frontend development |
| Vite | Development and build tool |
| Tailwind CSS | UI styling |
| Supabase | Backend services |
| PostgreSQL | Database management |
| PostGIS | Geospatial data management |
| Supabase Auth | User authentication |
| Supabase Storage | Complaint image storage |
| Leaflet | Interactive maps |
| Recharts | Data visualization |
| Lucide React | Icons |
| Vercel | Deployment |

---

## 🏗️ System Architecture

```text
             SWACHH NAGAR
                   |
          React + Vite Frontend
                   |
          Supabase Backend
                   |
      +------------+------------+
      |            |            |
  Supabase      PostgreSQL   Supabase
    Auth        + PostGIS     Storage
      |            |            |
  User Roles   Complaints    Evidence
      |        Assignments    Images
      |        History
      |
  +---+------------------+
  |          |           |
Citizen    Officer     Worker
  |          |           |
Report    Verify &     Complete
Issues    Assign       Tasks
  |          |           |
  +----------+-----------+
             |
      Complaint Tracking
       & Monitoring
```

---

## 🗂️ Main Application Modules

| Module | Description |
|---|---|
| Authentication | Secure user login and registration |
| Complaint Management | Register and manage civic complaints |
| Evidence Management | Upload and access complaint photographs |
| Case Assignment | Assign complaints to sanitation workers |
| Worker Management | Manage sanitation worker activities |
| Complaint History | Maintain complaint status and activity records |
| Map View | Display reported issues geographically |
| Analytics | Monitor complaint statistics and resolution progress |
| Notifications | Support complaint-related updates |

---

## 🗄️ Database Overview

The application uses Supabase PostgreSQL for structured data management.

Major database entities include:

- `profiles` – User profile information and roles.
- `complaints` – Citizen complaint details.
- `images` – Complaint evidence references.
- `history` – Complaint status history.
- `assignments` – Worker assignment records.
- `workers` – Sanitation worker information.
- `notifications` – User notifications.
- `support` – Support-related records.

PostGIS supports geographical data and location-based functionality.

---

## 🔐 Security and Access Management

- Role-based access for citizens, officers, and workers.
- Supabase authentication.
- Private complaint image storage.
- Signed URLs for controlled access to stored evidence.
- Database access policies to restrict unauthorized operations.

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- Git
- A Supabase account

### 1. Clone the Repository

```bash
git clone https://github.com/smritisingh09/SwachhNagar44.git
```

### 2. Navigate to the Project Directory

```bash
cd SwachhNagar44
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root and add your Supabase credentials:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Use your actual Supabase project credentials. Never commit private service-role keys or other secrets to GitHub.

### 5. Start the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

---

## 🌱 Future Enhancements

- AI-powered garbage classification from uploaded photographs.
- Automatic identification of frequently reported garbage locations.
- Smart complaint prioritization.
- Real-time notifications for complaint updates.
- Cleanliness campaign and workshop management.
- Advanced municipal performance analytics.
- Mobile-friendly experience and progressive web app support.

---

## 🌍 Social Impact

Swachh Nagar aims to contribute to cleaner and healthier communities by encouraging citizens to participate in cleanliness initiatives and helping municipal authorities manage sanitation activities more effectively.

The platform supports the broader vision of **Swachh Bharat Mission** through digital civic engagement and transparent complaint management.

---

## 👩‍💻 Project Repository

**GitHub:** https://github.com/smritisingh09/SwachhNagar44

**Project Name:** Swachh Nagar – Smart Civic Waste Management System

**Category:** Web Development | Smart City | Civic Technology

---

## 📄 License

This project is developed for educational and project demonstration purposes. A formal open-source license can be added separately if the project is intended for public reuse.

---

**Built with the vision of making our cities cleaner, smarter, and more responsible.** 🌿