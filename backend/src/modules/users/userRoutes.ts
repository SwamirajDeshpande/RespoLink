import { Router } from 'express';
import { z } from 'zod';
import { getDb, nowIso } from '../../db/database';
import { requireAuth } from '../../middleware/auth';
import { cleanText, phone, validate } from '../../middleware/validate';
import { handler, ok, unauthorized } from '../../utils/http';
import { hashPassword, loadAuthUser, verifyPassword } from '../auth/authService';
import { passwordSchema } from '../auth/authRoutes';

export const userRouter = Router();
userRouter.use(requireAuth);

userRouter.get('/profile', handler(async (req, res) => ok(res, { user: req.user })));

const profileSchema = z.object({
  name: cleanText(80).pipe(z.string().min(2)).optional(),
  phone: phone.optional().nullable(),
});

userRouter.put(
  '/profile',
  validate(profileSchema),
  handler(async (req, res) => {
    const body = req.valid!.body as z.infer<typeof profileSchema>;
    const u = req.user!;
    getDb().run('UPDATE users SET name = ?, phone = ?, updated_at = ? WHERE id = ?', [body.name ?? u.name, body.phone === undefined ? u.phone : body.phone, nowIso(), u.id]);
    ok(res, { user: loadAuthUser(u.id) });
  }),
);

const passwordChangeSchema = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema });

userRouter.put(
  '/password',
  validate(passwordChangeSchema),
  handler(async (req, res) => {
    const body = req.valid!.body as z.infer<typeof passwordChangeSchema>;
    const row = getDb().get('SELECT password_hash FROM users WHERE id = ?', [req.user!.id])!;
    if (!(await verifyPassword(body.currentPassword, row.password_hash))) throw unauthorized('Current password is incorrect');
    getDb().run('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?', [await hashPassword(body.newPassword), nowIso(), req.user!.id]);
    getDb().run('UPDATE refresh_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL', [nowIso(), req.user!.id]);
    ok(res, { changed: true });
  }),
);

userRouter.get(
  '/notifications',
  handler(async (req, res) => {
    const rows = getDb().all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user!.id]);
    const unread = getDb().get<{ n: number }>('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [req.user!.id])!.n;
    ok(res, {
      unread,
      items: rows.map((n) => ({ id: n.id, requestId: n.request_id, type: n.type, title: n.title, body: n.body, readAt: n.read_at, createdAt: n.created_at })),
    });
  }),
);

userRouter.post(
  '/notifications/read',
  handler(async (req, res) => {
    getDb().run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [nowIso(), req.user!.id]);
    ok(res, { read: true });
  }),
);
