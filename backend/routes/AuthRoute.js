import express from "express";
import {
    Login,
    Register,
    Me,
    Logout,
    verifyEmail
} from "../controller/Auth.js";
import { verifyUser } from "../middleware/AuthUser.js";

const router = express.Router();

router.post('/login', Login);
router.post('/register', Register);
router.get('/me', verifyUser, Me);
router.delete('/logout', verifyUser, Logout);
// Email verification route - must be after other routes
router.get('/auth/verify-email/:userId/:token', verifyEmail);

export default router;
