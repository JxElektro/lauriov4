-- Seed data for LaurioV4

-- Sample Mission: Email Reply
insert into missions (id, title, description, role_level, difficulty, config, xp_reward, energy_cost, order_index) values
(
  'mission_001',
  'Primer día: Responder correo de bienvenida',
  'Tu jefe te ha enviado un correo de bienvenida a la empresa. Debes responder de manera profesional confirmando tu asistencia a la reunión de orientación.',
  'intern',
  'easy',
  '{
    "initial_state": {
      "mail": [
        {
          "id": "m1",
          "from": "jefe@laurio.corp",
          "subject": "Bienvenido a Laurio Corp",
          "body": "Hola, bienvenido al equipo. Tendremos una reunión de orientación mañana a las 10:00 AM. Por favor confirma tu asistencia. Saludos, Director de RRHH"
        }
      ]
    },
    "steps": [
      {
        "id": "step_1",
        "instruction": "Responde al correo confirmando tu asistencia de manera profesional",
        "trigger": {
          "type": "email_reply",
          "expectedRecipient": "jefe@laurio.corp"
        },
        "rubric": "Evalúa: 1) Saludo formal apropiado, 2) Confirmación clara de asistencia, 3) Mención de hora específica, 4) Cierre profesional, 5) Ortografía y gramática correctas"
      }
    ]
  }'::jsonb,
  100,
  10,
  1
);
