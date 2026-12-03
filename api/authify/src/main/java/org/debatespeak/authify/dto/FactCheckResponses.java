package org.debatespeak.authify.dto;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.Instant;
import java.util.*;
public final class FactCheckResponses { private FactCheckResponses(){} public record Source(String title,String url){} public record Claim(long seq,@JsonProperty("speaker_id") UUID speakerId,@JsonProperty("speaker_name") String speakerName,String quote,String claim,String verdict,String confidence,String explanation,List<Source> sources){} public record Result(@JsonProperty("room_id") UUID roomId,String mode,@JsonProperty("checked_at") Instant checkedAt,List<Claim> claims){} }
