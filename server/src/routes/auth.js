const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { User, publicUser, STUDENT_ID_RE } = require('../models/User');
const { ApiError, asyncHandler, methodNotAllowed } = require('../middleware/errorHandler');
const { validateBody } = require('../middleware/validate');

const BCRYPT_COST = 12;
// Precomputed valid bcrypt hash used to keep timing consistent when email is not found.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const registerSchema = z.object({
  name: z.string({ required_error: 'Enter your full name.' })
    .trim()
    .min(2, 'Name must be between 2 and 80 characters.')
    .max(80, 'Name must be between 2 and 80 characters.'),
  email: z.string({ required_error: 'Enter a valid email address.' })
    .trim()
    .toLowerCase()
    .min(3, 'Enter a valid email address.')
    .max(120, 'Enter a valid email address.')
    .email('Enter a valid email address.'),
  studentId: z.string({ required_error: 'Enter a 6-digit student ID.' })
    .trim()
    .regex(STUDENT_ID_RE, 'Student ID must be exactly 6 digits.'),
  password: z.string({ required_error: 'Enter a password.' })
    .min(8, 'Password must be at least 8 characters.')
    .max(200, 'Password is too long.'),
}).strip(); // Explicitly strips any extra fields such as `role`

const loginSchema = z.object({
  email: z.string({ required_error: 'Enter a valid email address.' })
    .trim()
    .toLowerCase()
    .min(3, 'Enter a valid email address.')
    .max(120, 'Enter a valid email address.')
    .email('Enter a valid email address.'),
  password: z.string({ required_error: 'Enter your password.' })
    .min(1, 'Enter your password.')
    .max(200, 'Enter your password.'),
}).strip();

function createAuthRouter(auth, authLimiter) {
  const router = express.Router();

  router.route('/register')
    .post(
      authLimiter,
      validateBody(registerSchema),
      asyncHandler(async (req, res) => {
        const { name, email, studentId, password } = req.validated;

        const existingEmail = await User.exists({ email });
        if (existingEmail) {
          throw new ApiError(
            409,
            'An account with this email already exists.',
            'conflict',
            { email: 'This email is already registered.' }
          );
        }

        const existingStudent = await User.exists({ studentId });
        if (existingStudent) {
          throw new ApiError(
            409,
            'An account with this student ID already exists.',
            'conflict',
            { studentId: 'This student ID is already registered.' }
          );
        }

        const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

        // Role is always forced to 'member'; self-registration can never create a manager.
        const user = await User.create({
          name,
          email,
          studentId,
          passwordHash,
          role: 'member',
        });

        const token = auth.signToken(user);
        auth.setAuthCookie(res, token);

        res.status(201).json({ user: publicUser(user) });
      })
    )
    .all(methodNotAllowed(['POST']));

  router.route('/login')
    .post(
      authLimiter,
      validateBody(loginSchema),
      asyncHandler(async (req, res) => {
        const { email, password } = req.validated;

        const user = await User.findOne({ email }).select('+passwordHash');
        const hashToCheck = user ? user.passwordHash : DUMMY_HASH;
        const match = await bcrypt.compare(password, hashToCheck);

        if (!user || !match) {
          throw new ApiError(401, 'Email or password is incorrect.', 'unauthorized');
        }

        const token = auth.signToken(user);
        auth.setAuthCookie(res, token);

        res.status(200).json({ user: publicUser(user) });
      })
    )
    .all(methodNotAllowed(['POST']));

  router.route('/logout')
    .post(
      auth.requireAuth,
      (req, res) => {
        auth.clearAuthCookie(res);
        res.status(200).json({ ok: true });
      }
    )
    .all(methodNotAllowed(['POST']));

  router.route('/me')
    .get(
      auth.requireAuth,
      (req, res) => {
        res.status(200).json({ user: publicUser(req.user) });
      }
    )
    .all(methodNotAllowed(['GET']));

  return router;
}

module.exports = { createAuthRouter };
