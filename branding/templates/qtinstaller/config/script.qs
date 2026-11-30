function Controller()
{
    var appName = installer.value("Name")
    if (appName)
        installer.setValue("LogFileName", "/tmp/" + appName + "-installer.log")
    console.log("Controller script called")
}

Controller.prototype.ComponentSelectionPageCallback = function()
{
    gui.clickButton(buttons.NextButton);
}

Controller.prototype.ReadyForInstallationPageCallback = function() {
    console.log("Control script being called")
    try {
        var page = gui.pageWidgetByObjectName("DynamicInstallForAllUsersCheckBoxForm");
        if(page) {
            console.log("Control script being called")
            var choice = page.installForAllCheckBox.checked ? "true" : "false";
            installer.setValue("installForAllUsers", choice);
        } 
    } catch(e) {
        console.log(e);
    }
}

Controller.prototype.FinishedPageCallback = function() {
    if (systemInfo.productType !== "macos")
        return

    try {
        var targetDir = installer.value("TargetDir")
        var appName = installer.value("Name")
        var artifacts = [
            targetDir + "/uninstall.app",
            targetDir + "/uninstall.app.new",
            targetDir + "/uninstall.ini",
            targetDir + "/uninstall.dat",
            targetDir + "/uninstall.dat.new",
            targetDir + "/installer.dat",
            targetDir + "/components.xml",
            targetDir + "/network.xml",
            targetDir + "/installerResources",
            targetDir + "/InstallationLog.txt",
            targetDir + "/Licenses",
            targetDir + "/" + appName // legacy wrapper layout
        ]

        for (var i = 0; i < artifacts.length; i++) {
            console.log("Removing Qt IFW artifact: " + artifacts[i])
            installer.execute("/bin/rm", ["-rf", artifacts[i]])
        }
    } catch (e) {
        console.log("macOS installer cleanup failed (ignored): " + e)
    }
}
