const jsonBody = (schema: string) => ({
  required: true,
  content: {
    "application/json": {
      schema: { $ref: `#/components/schemas/${schema}` },
    },
  },
});

const successResponse = {
  description: "Successful response",
  content: { "application/json": { schema: { type: "object" } } },
};

const errorResponse = {
  description: "Request failed",
  content: {
    "application/json": {
      schema: { $ref: "#/components/schemas/ApiError" },
    },
  },
};

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Developer Timesheet API",
    version: "1.0.0",
    description:
      "Timer and timesheet endpoints. Sign in to this app first; Swagger UI sends the same-origin session cookie automatically.",
  },
  servers: [{ url: "/", description: "Current application origin" }],
  tags: [
    { name: "Timer" },
    { name: "Projects" },
    { name: "Entries" },
    { name: "Timesheets" },
  ],
  paths: {
    "/api/me/timer": {
      get: {
        tags: ["Timer"],
        summary: "Get the current user's active timer",
        parameters: [
          {
            name: "slug",
            in: "query",
            required: false,
            schema: { type: "string", default: "andortech" },
          },
        ],
        responses: { "200": successResponse, "401": errorResponse, "403": errorResponse },
      },
      patch: {
        tags: ["Timer"],
        summary: "Update the running timer",
        parameters: [
          {
            name: "slug",
            in: "query",
            required: false,
            schema: { type: "string", default: "andortech" },
          },
        ],
        requestBody: jsonBody("UpdateTimer"),
        responses: {
          "200": successResponse,
          "409": errorResponse,
          "422": errorResponse,
        },
      },
      delete: {
        tags: ["Timer"],
        summary: "Discard the running timer",
        parameters: [
          {
            name: "slug",
            in: "query",
            required: false,
            schema: { type: "string", default: "andortech" },
          },
        ],
        requestBody: jsonBody("ExpectedVersion"),
        responses: { "200": successResponse, "409": errorResponse },
      },
    },
    "/api/me/timer/stop": {
      post: {
        tags: ["Timer"],
        summary: "Stop the running timer and save an entry",
        parameters: [
          {
            name: "slug",
            in: "query",
            required: false,
            schema: { type: "string", default: "andortech" },
          },
        ],
        requestBody: jsonBody("StopTimer"),
        responses: { "200": successResponse, "409": errorResponse },
      },
    },
    "/api/w/{slug}/timer": {
      post: {
        tags: ["Timer"],
        summary: "Start or switch the running timer",
        parameters: [{ $ref: "#/components/parameters/Slug" }],
        requestBody: jsonBody("StartTimer"),
        responses: { "201": successResponse, "409": errorResponse, "422": errorResponse },
      },
    },
    "/api/w/{slug}/projects": {
      get: {
        tags: ["Projects"],
        summary: "List workspace projects and active tracking options",
        parameters: [{ $ref: "#/components/parameters/Slug" }],
        responses: { "200": successResponse, "403": errorResponse },
      },
    },
    "/api/w/{slug}/time-entries": {
      get: {
        tags: ["Entries"],
        summary: "List the current user's entries for a date",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          {
            name: "date",
            in: "query",
            required: true,
            schema: { type: "string", format: "date" },
          },
        ],
        responses: { "200": successResponse, "422": errorResponse },
      },
      post: {
        tags: ["Entries"],
        summary: "Create a manual time entry",
        parameters: [{ $ref: "#/components/parameters/Slug" }],
        requestBody: jsonBody("ManualEntry"),
        responses: {
          "201": successResponse,
          "409": errorResponse,
          "422": errorResponse,
        },
      },
    },
    "/api/w/{slug}/time-entries/{entryId}": {
      patch: {
        tags: ["Entries"],
        summary: "Edit a time entry",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          { $ref: "#/components/parameters/EntryId" },
        ],
        requestBody: jsonBody("UpdateEntry"),
        responses: { "200": successResponse, "409": errorResponse, "422": errorResponse },
      },
      delete: {
        tags: ["Entries"],
        summary: "Soft-delete a time entry",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          { $ref: "#/components/parameters/EntryId" },
        ],
        requestBody: jsonBody("ExpectedVersion"),
        responses: { "200": successResponse, "409": errorResponse },
      },
    },
    "/api/w/{slug}/time-entries/{entryId}/acknowledge-overlap": {
      post: {
        tags: ["Entries"],
        summary: "Acknowledge an overlapping entry",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          { $ref: "#/components/parameters/EntryId" },
        ],
        requestBody: jsonBody("AcknowledgeOverlap"),
        responses: { "200": successResponse, "409": errorResponse, "422": errorResponse },
      },
    },
    "/api/w/{slug}/timesheets/{weekStart}": {
      get: {
        tags: ["Timesheets"],
        summary: "Get the current user's weekly timesheet",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          {
            name: "weekStart",
            in: "path",
            required: true,
            schema: { type: "string", format: "date" },
          },
        ],
        responses: { "200": successResponse, "422": errorResponse },
      },
    },
    "/api/w/{slug}/timesheets/{weekStart}/submit": {
      post: {
        tags: ["Timesheets"],
        summary: "Submit the timesheet",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          {
            name: "weekStart",
            in: "path",
            required: true,
            schema: { type: "string", format: "date" },
          },
        ],
        requestBody: jsonBody("SubmitTimesheet"),
        responses: { "200": successResponse, "409": errorResponse },
      },
    },
    "/api/w/{slug}/timesheets/{weekStart}/withdraw": {
      post: {
        tags: ["Timesheets"],
        summary: "Withdraw a submitted timesheet",
        parameters: [
          { $ref: "#/components/parameters/Slug" },
          {
            name: "weekStart",
            in: "path",
            required: true,
            schema: { type: "string", format: "date" },
          },
        ],
        requestBody: jsonBody("ExpectedVersionWithTimesheet"),
        responses: { "200": successResponse, "409": errorResponse },
      },
    },
  },
  components: {
    parameters: {
      Slug: {
        name: "slug",
        in: "path",
        required: true,
        schema: { type: "string", example: "andortech" },
      },
      EntryId: {
        name: "entryId",
        in: "path",
        required: true,
        schema: { type: "string", format: "uuid" },
      },
    },
    schemas: {
      ApiError: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: {
              code: { type: "string" },
              message: { type: "string" },
              details: { type: "object", nullable: true },
            },
          },
        },
      },
      ExpectedVersion: {
        type: "object",
        required: ["expectedVersion"],
        properties: { expectedVersion: { type: "integer", minimum: 1 } },
      },
      ExpectedVersionWithTimesheet: {
        type: "object",
        required: ["timesheetId", "expectedVersion"],
        properties: {
          timesheetId: { type: "string", format: "uuid" },
          expectedVersion: { type: "integer", minimum: 1 },
        },
      },
      StartTimer: {
        type: "object",
        required: ["projectId"],
        properties: {
          projectId: { type: "string", format: "uuid" },
          taskId: { type: "string", format: "uuid", nullable: true },
          description: { type: "string", maxLength: 2000 },
          billable: { type: "boolean" },
          onRunning: { type: "string", enum: ["fail", "switch"], default: "fail" },
        },
      },
      StopTimer: {
        allOf: [
          { $ref: "#/components/schemas/ExpectedVersion" },
          {
            type: "object",
            properties: { endAt: { type: "string", format: "date-time" } },
          },
        ],
      },
      UpdateTimer: {
        allOf: [
          { $ref: "#/components/schemas/ExpectedVersion" },
          {
            type: "object",
            properties: {
              projectId: { type: "string", format: "uuid" },
              taskId: { type: "string", format: "uuid", nullable: true },
              description: { type: "string", maxLength: 2000 },
              billable: { type: "boolean" },
              startedAt: { type: "string", format: "date-time" },
            },
          },
        ],
      },
      ManualEntry: {
        type: "object",
        required: ["projectId", "startAt", "endAt", "timeZone"],
        properties: {
          projectId: { type: "string", format: "uuid" },
          taskId: { type: "string", format: "uuid", nullable: true },
          description: { type: "string", maxLength: 2000 },
          billable: { type: "boolean" },
          startAt: { type: "string", format: "date-time", example: "2026-12-23T09:00:00+05:30" },
          endAt: { type: "string", format: "date-time", example: "2026-12-23T10:00:00+05:30" },
          timeZone: { type: "string", example: "Asia/Kolkata" },
        },
      },
      UpdateEntry: {
        type: "object",
        required: ["expectedVersion", "changes"],
        properties: {
          expectedVersion: { type: "integer", minimum: 1 },
          changes: { $ref: "#/components/schemas/ManualEntryChanges" },
        },
      },
      ManualEntryChanges: {
        type: "object",
        properties: {
          projectId: { type: "string", format: "uuid" },
          taskId: { type: "string", format: "uuid", nullable: true },
          description: { type: "string", maxLength: 2000 },
          billable: { type: "boolean" },
          startAt: { type: "string", format: "date-time" },
          endAt: { type: "string", format: "date-time" },
          timeZone: { type: "string" },
        },
      },
      AcknowledgeOverlap: {
        type: "object",
        required: ["expectedVersion", "note"],
        properties: {
          expectedVersion: { type: "integer", minimum: 1 },
          note: { type: "string", minLength: 5, maxLength: 2000 },
        },
      },
      SubmitTimesheet: {
        type: "object",
        required: ["timesheetId", "expectedVersion"],
        properties: {
          timesheetId: { type: "string", format: "uuid" },
          expectedVersion: { type: "integer", minimum: 1 },
          confirmEmpty: { type: "boolean", default: false },
        },
      },
    },
  },
} as const;
