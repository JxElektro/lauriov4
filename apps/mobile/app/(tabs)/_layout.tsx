import { Tabs } from 'expo-router';
import { theme } from '@laurio/shared/src/theme';
// We'll use simple text for now to avoid icon dependency issues initially
// In a real app we'd use @expo/vector-icons

export default function TabsLayout() {
    return (
        <Tabs
            screenOptions={{
                headerShown: false,
                tabBarActiveTintColor: theme.colors.primary[500],
                tabBarInactiveTintColor: theme.colors.text.secondary,
                tabBarStyle: {
                    borderTopColor: theme.colors.neutral[200],
                    backgroundColor: theme.colors.surface,
                },
            }}
        >
            <Tabs.Screen
                name="missions"
                options={{
                    title: 'Missions',
                    // tabBarIcon: ({ color }) => <Icon name="list" color={color} />,
                }}
            />
            <Tabs.Screen
                name="profile"
                options={{
                    title: 'Profile',
                    // tabBarIcon: ({ color }) => <Icon name="user" color={color} />,
                }}
            />
        </Tabs>
    );
}
