using System;
using System.Linq;
using Newtonsoft.Json;

public class CPHInline
{
    private object Read(object value, params string[] names)
    {
        foreach (string name in names)
        {
            var property = value.GetType().GetProperty(name);
            if (property != null) return property.GetValue(value, null);
        }
        return null;
    }

    public bool Execute()
    {
        if (!CPH.TryGetArg("petsOperation", out string operation) ||
            !CPH.TryGetArg("petsChannel", out string channel)) return false;

        var broadcaster = CPH.TwitchGetBroadcaster();
        if (broadcaster == null || !String.Equals(broadcaster.UserLogin, channel, StringComparison.OrdinalIgnoreCase))
        {
            CPH.LogInfo("StreamPets: connected Twitch channel does not match settings");
            return false;
        }

        if (operation == "sync")
        {
            var rewards = CPH.TwitchGetRewards().Select(reward => new
            {
                id = reward.Id,
                title = reward.Title,
                cost = reward.Cost,
                input = Read(reward, "IsUserInputRequired", "UserInputRequired"),
                skipQueue = Read(reward, "ShouldRedemptionsSkipRequestQueue", "RedemptionsSkipQueue", "SkipQueue"),
                managed = Read(reward, "IsOurs", "IsManaged", "Managed")
            }).ToArray();
            CPH.WebsocketBroadcastString("pets-sync|" + JsonConvert.SerializeObject(new { channel = broadcaster.UserLogin.ToLowerInvariant(), rewards }));
            return true;
        }

        if (operation == "chat")
        {
            if (!CPH.TryGetArg("petsNoticeId", out string noticeId) || !Guid.TryParse(noticeId, out _) ||
                !CPH.TryGetArg("petsMessage", out string message)) return false;
            string key = "StreamPets." + channel + ".notice." + noticeId;
            try
            {
                if (CPH.GetGlobalVar<bool>(key, true) != true)
                {
                    message = message.Replace("\r", " ").Replace("\n", " ");
                    if (message.Length > 450) message = message.Substring(0, 450);
                    CPH.SendMessage(message, true, true);
                    CPH.SetGlobalVar(key, true, true);
                }
                CPH.WebsocketBroadcastString("pets-chat|" + noticeId + "|ok");
            }
            catch
            {
                CPH.WebsocketBroadcastString("pets-chat|" + noticeId + "|error");
            }
            return true;
        }

        if ((operation != "cancel" && operation != "fulfill") ||
            !CPH.TryGetArg("rewardId", out string rewardId) || !Guid.TryParse(rewardId, out _) ||
            !CPH.TryGetArg("redemptionId", out string redemptionId) || !Guid.TryParse(redemptionId, out _)) return false;

        bool ok = false;
        string receiptKey = "StreamPets." + channel + ".receipt." + redemptionId;
        string receipt = operation + "|" + rewardId;
        try
        {
            if (CPH.GetGlobalVar<string>(receiptKey, true) == receipt) ok = true;
            else
            {
                ok = operation == "cancel" ? CPH.TwitchRedemptionCancel(rewardId, redemptionId) : CPH.TwitchRedemptionFulfill(rewardId, redemptionId);
                if (ok) CPH.SetGlobalVar(receiptKey, receipt, true);
            }
        }
        catch (Exception error)
        {
            CPH.LogInfo("StreamPets redemption failed: " + error.Message);
        }
        CPH.WebsocketBroadcastString("pets-resolution|" + operation + "|" + redemptionId + "|" + (ok ? "ok" : "error"));
        return true;
    }
}
