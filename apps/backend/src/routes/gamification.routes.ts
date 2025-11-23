import { Router } from 'express';
import { mockDb } from '../services/supabase.service';

const router = Router();

router.get('/shop', async (req, res) => {
  try {
    const items = await mockDb.getShopItems();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch shop items' });
  }
});

router.get('/inventory', async (req, res) => {
  try {
    const { userId } = req.query;
    if (!userId) return res.status(400).json({ error: 'UserId required' });
    
    const items = await mockDb.getInventory(userId as string);
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch inventory' });
  }
});

router.post('/shop/buy', async (req, res) => {
  try {
    const { userId, itemId } = req.body;
    const result = await mockDb.buyItem(userId, itemId);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
});

export default router;
