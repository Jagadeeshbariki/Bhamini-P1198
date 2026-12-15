
import React, { useState, useEffect } from 'react';
import { AuthProvider } from './contexts/AuthProvider';
import { useAuth } from './hooks/useAuth';
import Header from './components/Header';
import HomePage from './components/HomePage';
import LoginPage from './components/LoginPage';
import ReportPage from './components/ReportPage';
import MarkAttendancePage from './components/MarkAttendancePage';
import AdminPage from './components/AdminPage';
import BudgetTrackerPage from './components/BudgetTrackerPage';
import FieldMISPage from './components/FieldMISPage';
import BaselinePage from './components/BaselinePage';
import ContributionPage from './components/ContributionPage';
import BeneficiaryExplorer from './components/BeneficiaryExplorer';
import AssetTrackingDashboard from './components/AssetTrackingDashboard';
import ActivityDashboards from './components/ActivityDashboards';
import ODKAssetDistribution from './components/ODKAssetDistribution';
import ODKDashboardSection from './components/ODKDashboardSection';
import CapacityBuildingDashboard from './components/CapacityBuildingDashboard';
import InstitutionDashboard from './components/InstitutionDashboard';
import ActivityStatusDashboard from './components/ActivityStatusDashboard';
import BeneficiaryAcknowledgementPortal from './components/BeneficiaryAcknowledgementPortal';
import DashboardsPortal from './components/DashboardsPortal';
import AutoInstallBanner from './components/AutoInstallBanner';
import MarkStaffAttendance from './components/MarkStaffAttendance';
import AttendanceMonitoring from './components/AttendanceMonitoring';
import UploadLettersDashboard from './components/UploadLettersDashboard';
import WaterCollectiveModule from './components/WaterCollectiveModule';
import BrandingDashboard from './components/BrandingDashboard';
import { APP_VERSION } from './config';
import { ArrowLeft } from 'lucide-react';

type Page = 'home' | 'login' | 'attendance-report' | 'mark-attendance' | 'admin' | 'budget-tracker' | 'field-mis' | 'baseline' | 'contribution' | 'activities' | 'activity-dashboards' | 'dashboards' | 'beneficiary-explorer' | 'asset-tracking' | 'odk-asset-distribution' | 'odk-dashboard' | 'staff-attendance' | 'attendance-monitoring' | 'capacity-building' | 'institution-dashboard' | 'activity-status' | 'beneficiary-acknowledgement' | 'upload-letters' | 'water-collective' | 'branding';

const AppContent: React.FC = () => {
    const [page, setPage] = useState<Page>(() => {
        const hash = window.location.hash.replace('#', '') as Page;
        const validPages: Page[] = ['home', 'login', 'attendance-report', 'mark-attendance', 'admin', 'budget-tracker', 'field-mis', 'baseline', 'contribution', 'activities', 'activity-dashboards', 'dashboards', 'beneficiary-explorer', 'asset-tracking', 'odk-asset-distribution', 'odk-dashboard', 'staff-attendance', 'attendance-monitoring', 'capacity-building', 'institution-dashboard', 'activity-status', 'beneficiary-acknowledgement', 'upload-letters', 'water-collective', 'branding'];
        return validPages.includes(hash) ? hash : 'home';
    });
    const { user, logout } = useAuth();
    const [lastProtectedPage, setLastProtectedPage] = useState<Page>('home');

    // Sync state with hash changes (e.g., browser back/forward)
    useEffect(() => {
        const handleHashChange = () => {
            const hash = window.location.hash.replace('#', '') as Page;
            const validPages: Page[] = ['home', 'login', 'attendance-report', 'mark-attendance', 'admin', 'budget-tracker', 'field-mis', 'baseline', 'contribution', 'activities', 'activity-dashboards', 'dashboards', 'beneficiary-explorer', 'asset-tracking', 'odk-asset-distribution', 'odk-dashboard', 'staff-attendance', 'attendance-monitoring', 'capacity-building', 'institution-dashboard', 'activity-status', 'beneficiary-acknowledgement', 'upload-letters', 'water-collective', 'branding'];
            if (validPages.includes(hash)) {
                setPage(hash);
            }
        };

        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, []);

    // Update hash when page state changes
    useEffect(() => {
        if (window.location.hash !== `#${page}`) {
            window.location.hash = page;
        }
    }, [page]);

    useEffect(() => {
        const checkVersion = () => {
            const storedVersion = localStorage.getItem('app_version');
            if (storedVersion && storedVersion !== APP_VERSION) {
                console.log(`System updating from ${storedVersion} to ${APP_VERSION}`);
                localStorage.setItem('app_version', APP_VERSION);
                
                // Safer reload attempt - prevent loops
                const reloadCount = parseInt(sessionStorage.getItem('app_reload_count') || '0');
                if (reloadCount < 3) {
                    sessionStorage.setItem('app_reload_count', (reloadCount + 1).toString());
                    window.location.reload();
                } else {
                    console.error("Too many reloads detected. Stale cache might be persistent.");
                    // Don't remove the count yet, so we don't restart the loop immediately if user manually reloads
                }
            } else if (!storedVersion) {
                localStorage.setItem('app_version', APP_VERSION);
                sessionStorage.removeItem('app_reload_count');
            } else {
                // Version matches, clear reload count for next update
                sessionStorage.removeItem('app_reload_count');
            }
        };
        checkVersion();
    }, []);

    useEffect(() => {
        const protectedPages: Page[] = ['attendance-report', 'mark-attendance', 'admin', 'budget-tracker', 'field-mis', 'baseline', 'contribution', 'activity-dashboards', 'dashboards', 'beneficiary-explorer', 'asset-tracking', 'odk-asset-distribution', 'odk-dashboard', 'staff-attendance', 'attendance-monitoring', 'capacity-building', 'institution-dashboard', 'upload-letters', 'water-collective', 'branding'];
        
        // Handle unauthenticated access to protected pages
        if (!user && protectedPages.includes(page)) {
            setTimeout(() => {
                setLastProtectedPage(page);
                setPage('login');
            }, 0);
            return;
        }

        // Role-based Access Enforcement
        if (user) {
            const isField = user.role === 'field';
            const isProject = user.role === 'project';
            const isDA = user.role === 'da';
            const isTL = user.role === 'tl';
            const isAdmin = user.role === 'admin';

            // Only DA and Admin can access Upload Letters and Beneficiary Acknowledgement
            if ((page === 'upload-letters' || page === 'beneficiary-acknowledgement') && !isAdmin && !isDA) {
                setTimeout(() => setPage('home'), 0);
                return;
            }

            // Only Admin can access Admin console
            if (page === 'admin' && !isAdmin) {
                setTimeout(() => setPage('home'), 0);
                return;
            }
        }
    }, [user, page]);

    const handleNavigate = (targetPage: Page) => {
        setPage(targetPage);
        window.location.hash = targetPage;
    };

    const handleLoginSuccess = () => {
        if (lastProtectedPage && lastProtectedPage !== 'login') {
            setPage(lastProtectedPage);
        } else {
            setPage('home');
        }
    };

    const handleLogout = () => {
        logout();
        setPage('home');
    };

    const renderPage = () => {
        switch (page) {
            case 'home':
                return <HomePage />;
            case 'attendance-report':
                return <ReportPage />;
            case 'mark-attendance':
                return <MarkAttendancePage />;
            case 'staff-attendance':
                return <MarkStaffAttendance />;
            case 'attendance-monitoring':
                return <AttendanceMonitoring />;
            case 'admin':
                return <AdminPage />;
            case 'budget-tracker':
                return <BudgetTrackerPage />;
            case 'field-mis':
                return <FieldMISPage />;
            case 'baseline':
                return <BaselinePage />;
            case 'contribution':
                return <ContributionPage />;
            case 'activities':
            case 'activity-dashboards':
                return <ActivityDashboards onBack={() => handleNavigate('dashboards')} />;
            case 'dashboards':
                return <DashboardsPortal onNavigate={handleNavigate} />;
            case 'beneficiary-explorer':
                return <BeneficiaryExplorer onBack={() => handleNavigate('dashboards')} />;
            case 'asset-tracking':
                return <AssetTrackingDashboard onBack={() => handleNavigate('dashboards')} />;
            case 'odk-dashboard':
                return <ODKDashboardSection />;
            case 'odk-asset-distribution':
                return <ODKAssetDistribution onBack={() => handleNavigate('dashboards')} />;
            case 'capacity-building':
                return (
                    <div className="space-y-6">
                        <button 
                            onClick={() => handleNavigate('dashboards')}
                            className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors group"
                        >
                            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                            Back to Dashboards
                        </button>
                        <CapacityBuildingDashboard />
                    </div>
                );
            case 'institution-dashboard':
                return (
                    <div className="space-y-6">
                        <button 
                            onClick={() => handleNavigate('dashboards')}
                            className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors group"
                        >
                            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                            Back to Dashboards
                        </button>
                        <InstitutionDashboard />
                    </div>
                );
            case 'beneficiary-acknowledgement':
                return (
                    <div className="space-y-6">
                        <button 
                            onClick={() => handleNavigate('dashboards')}
                            className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors group"
                        >
                            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                            Back to Dashboards
                        </button>
                        <BeneficiaryAcknowledgementPortal />
                    </div>
                );
            case 'activity-status':
                return (
                    <div className="space-y-6">
                        <button 
                            onClick={() => handleNavigate('dashboards')}
                            className="flex items-center gap-2 text-xs font-black text-gray-400 uppercase tracking-widest hover:text-indigo-600 transition-colors group"
                        >
                            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                            Back to Dashboards
                        </button>
                        <ActivityStatusDashboard onBack={() => handleNavigate('dashboards')} />
                    </div>
                );
            case 'upload-letters':
                return <UploadLettersDashboard onBack={() => handleNavigate('dashboards')} />;
            case 'water-collective':
                return <WaterCollectiveModule onBack={() => handleNavigate('dashboards')} />;
            case 'branding':
                return <BrandingDashboard onBack={() => handleNavigate('dashboards')} />;
            case 'login':
                return <LoginPage onLoginSuccess={handleLoginSuccess} />;
            default:
                return <HomePage />;
        }
    };

    return (
        <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-950 transition-colors">
            <Header currentPage={page} onNavigate={handleNavigate} onLogout={handleLogout} />
            <main className="flex-grow w-full p-4 md:p-6 lg:p-8 pt-24 lg:pt-32">
                {renderPage()}
            </main>
            <footer className="bg-white dark:bg-gray-900 border-t dark:border-gray-800 p-6 text-center text-sm text-gray-500 dark:text-gray-400">
                <div className="flex flex-col items-center gap-2">
                    <p>© {new Date().getFullYear()} Bhamini-P1198. CSR MIS Framework.</p>
                    <p className="text-[10px] font-mono opacity-50 uppercase tracking-[0.3em]">System v{APP_VERSION}</p>
                </div>
            </footer>
            
            {/* Automatic Install Notification */}
            <AutoInstallBanner />
        </div>
    );
}

const App: React.FC = () => {
    return (
        <AuthProvider>
            <AppContent />
        </AuthProvider>
    );
};

export default App;
